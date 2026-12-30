/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { DatabaseSync } from 'node:sqlite'
import { initial, change } from '../queue.js'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
mkdirSync('review', { recursive: true })
const db = new DatabaseSync('review/v1-' + randomUUID() + '.sqlite')
const q = initial(false)
change(q, { op: 'take', service: 'C', epoch: q.epoch }, randomUUID())
db.exec('CREATE TABLE state(id INTEGER PRIMARY KEY,doc TEXT NOT NULL)')
db.prepare('INSERT INTO state VALUES(1,?)').run(JSON.stringify(q))
console.log(db.location())
db.close()
