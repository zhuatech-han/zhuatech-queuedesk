/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { createServer } from 'node:http'
import { initial, advance, change } from './queue.js'
import { snapshot } from './representation.js'
import { validateSite, loadSite } from './config.js'
import { authorize } from './access.js'
const secret = process.env.ENGINE_SECRET
if (!secret || secret.length < 32) throw Error('缺少内部认证配置')
const defaults = loadSite()
// 只处理本次事务传入的快照。持久化、会话和审计统一由 Spring 负责。
createServer(async (req, res) => {
  const reply = (obj, status = 200) => {
    res.writeHead(status, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify(obj))
  }
  if (req.url === '/health') return reply({ ok: true })
  if (req.method !== 'POST' || req.headers['x-engine'] !== secret) return reply({}, 403)
  try {
    let raw = ''
    req.setEncoding('utf8')
    for await (const piece of req) {
      raw += piece
      if (raw.length > 64 * 1024 * 1024) return reply({}, 413)
    }
    const { doc, config, owner, role, body, tick, seed } = JSON.parse(raw)
    const site = config ? validateSite(JSON.parse(config)) : defaults
    const q = doc ? JSON.parse(doc) : initial(false)
    const before = q.revision
    if (tick) {
      if (!advance(q)) return reply({ changed: false })
    } else if (body) {
      if (!authorize(role, body.op, body.desk)) return reply({ error: '无权操作' }, 403)
      change(q, body, owner, site)
    }
    const changed = !doc || q.revision !== before || !!seed
    const schedule = !!q.rules?.automatic || q.tickets.some((t) => t.timeoutAt || t.expireAt)
    const state = tick ? undefined : snapshot(q, owner, role, site, false)
    reply({
      changed,
      schedule,
      state,
      doc: changed ? JSON.stringify(q) : undefined,
      tickets: changed
        ? q.tickets.map(
            ({
              id,
              day,
              code,
              service,
              status,
              desk,
              at,
              firstCalled,
              started,
              end,
              rating,
              calls,
            }) => ({
              id,
              day,
              code,
              service,
              status,
              desk,
              at,
              firstCalled,
              started,
              end,
              rating,
              calls,
            }),
          )
        : undefined,
    })
  } catch (e) {
    reply({ error: e instanceof TypeError || e instanceof SyntaxError ? '请核对参数' : e.message }, 409)
  }
}).listen(8081, '0.0.0.0')
