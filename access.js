// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { randomBytes, createHash, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { dataDir } from './config.js'
export const roles = ['admin', '01', '02', '03']
export const keysFile = join(dataDir, 'access.json')
export const token = () => randomBytes(32).toString('base64url')
export const digest = (value) => createHash('sha256').update(value, 'utf8').digest('hex')
/** 检查当前身份是否可以执行目标窗口操作。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function authorize(role, op, desk, demo = false) {
  if (['take', 'cancel', 'rate', 'like'].includes(op)) return true
  if (['demo', 'empty'].includes(op)) return demo
  if (op === 'rules') return role === 'admin'
  return (
    ['assist', 'pause', 'resume', 'next', 'serve', 'recall', 'done', 'missed'].includes(op) &&
    (role === 'admin' || (roles.includes(role) && role === desk))
  )
}
/** 为单机模式建立登录与会话管理。 https://www.zhuatech.cn/ 商业授权微信 zhuatech / zhuatech2 */
export function accessControl(isDemo) {
  const live = new Map(),
    attempts = new Map()
  let hashes = {}
  if (!isDemo) {
    try {
      hashes = JSON.parse(readFileSync(keysFile, 'utf8'))
    } catch {
      throw Error('请先运行 npm run setup 初始化本机登录密钥')
    }
    if (!roles.every((r) => /^[0-9a-f]{64}$/.test(hashes[r]))) throw Error('登录配置不完整')
  }
  const ttl = 8 * 3600 * 1000
  setInterval(() => {
    for (const [id, s] of live) if (s.until <= Date.now()) live.delete(id)
    for (const [id, s] of attempts) if (s.until <= Date.now()) attempts.delete(id)
  }, 60000).unref()
  return {
    role(id) {
      if (isDemo) return 'admin'
      const session = live.get(id)
      return session?.until > Date.now() ? session.role : 'guest'
    },
    logout(id) {
      live.delete(id)
    },
    login(key, source, prior) {
      const now = Date.now()
      let a = attempts.get(source)
      if (!a || a.until <= now) a = { n: 0, until: now + 60000 }
      if (a.n >= 12) return { status: 429, error: '尝试次数过多，请稍后再试' }
      const input = Buffer.from(digest(typeof key === 'string' ? key : ''), 'hex')
      const role = !isDemo && roles.find((k) => timingSafeEqual(input, Buffer.from(hashes[k], 'hex')))
      if (!role) {
        a.n++
        attempts.set(source, a)
        return { status: 401, error: '密钥无效' }
      }
      attempts.delete(source)
      live.delete(prior)
      const session = token()
      live.set(session, { role, until: now + ttl })
      return { session, seconds: ttl / 1000 }
    },
  }
}
