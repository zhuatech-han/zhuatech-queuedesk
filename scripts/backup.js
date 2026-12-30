// Copyright 2026 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, chmodSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { dataDir } from '../config.js'
const dir = resolve(process.env.QUEUE_BACKUPS || 'backups')
mkdirSync(dir, { recursive: true, mode: 0o700 })
const target = join(dir, 'queue-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite')
const db = new DatabaseSync(join(dataDir, 'queue.sqlite'), { readOnly: true })
db.prepare('VACUUM INTO ?').run(target)
db.close()
chmodSync(target, 0o600)
const copy = new DatabaseSync(target, { readOnly: true })
if (copy.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok')
  throw Error('备份完整性检查失败')
const q = JSON.parse(copy.prepare('SELECT doc FROM state WHERE id=1').get().doc)
console.log('已校验备份', target, '号票数', q.tickets.length)
copy.close()
