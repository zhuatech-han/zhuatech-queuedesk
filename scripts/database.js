/* 知华科技（上海如静知华信息科技有限公司） · https://www.zhuatech.cn/ · 商业授权微信 zhuatech / zhuatech2 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, openSync, closeSync, statSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { validateSite } from '../config.js'
import { snapshot } from '../representation.js'
import assert from 'node:assert/strict'

const [operation, file, siteFile] = process.argv.slice(2)
const run = (cmd, input, output) => {
  const r = spawnSync(
    'docker',
    ['compose', 'exec', '-T', 'mysql', 'sh', '-ec', 'export MYSQL_PWD="$MYSQL_PASSWORD"; ' + cmd],
    {
      input,
      stdio: [input === undefined ? 'ignore' : 'pipe', output ?? 'pipe', 'inherit'],
      encoding: 'utf8',
    },
  )
  if (r.status !== 0) throw Error('数据库命令失败')
  return r.stdout?.trim()
}
const sql = (s) => run('mysql -N -B -uqueuedesk zhuatech_queuedesk', s)
const digest = (path) => createHash('sha256').update(readFileSync(path)).digest('hex')
const hex = (value) =>
  "CONVERT(UNHEX('" + Buffer.from(JSON.stringify(value)).toString('hex') + "') USING utf8mb4)"
process.umask(0o077)
if (operation === 'backup') {
  mkdirSync('backups', { recursive: true, mode: 0o700 })
  const name = 'backups/queuedesk-' + Date.now() + '.sql'
  const fd = openSync(name, 'wx', 0o600)
  try {
    run(
      'mysqldump -uqueuedesk --no-tablespaces --single-transaction --skip-lock-tables --set-gtid-purged=OFF zhuatech_queuedesk',
      undefined,
      fd,
    )
  } finally {
    closeSync(fd)
  }
  assert(statSync(name).size > 100)
  writeFileSync(name + '.sha256', digest(name) + '\n', { flag: 'wx' })
  console.log(name)
} else if (operation === 'restore-new') {
  // 只接受离线、全新且完全空白的目标库。校验文件与备份分开保存。
  assert.equal(
    sql('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()'),
    '0',
    '仅可恢复到全新数据库',
  )
  assert.equal(digest(file), readFileSync(file + '.sha256', 'utf8').trim(), '备份校验失败')
  run('mysql -uqueuedesk zhuatech_queuedesk', readFileSync(file))
  console.log('已恢复号票数', sql('SELECT COUNT(*) FROM q_ticket'))
} else if (operation === 'import-v1') {
  // 仅读自己导出的旧版副本，保留旧库和密钥。已有数据的目标一律拒绝合并。
  const db = new DatabaseSync(file, { readOnly: true })
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok')
  const doc = JSON.parse(db.prepare('SELECT doc FROM state WHERE id=1').get().doc)
  db.close()
  const config = validateSite(JSON.parse(readFileSync(siteFile || 'site.json', 'utf8')))
  assert.equal(doc.demo, false, '禁止把演示数据导入正式队列')
  assert(!/[<>&\\]/.test(JSON.stringify(doc)), '旧数据含不支持的字符')
  assert.equal(new Set(doc.tickets.map((t) => t.code)).size, doc.tickets.length)
  for (const t of doc.tickets) {
    assert(
      /^[ABCD]\d+$/.test(t.code) &&
        t.service === t.code[0] &&
        Number(t.code.slice(1)) <= doc.seq[t.service],
    )
    assert(/^[a-f0-9-]{36}$/.test(t.id) && /^\d{4}-\d{2}-\d{2}$/.test(t.day))
    assert(['waiting', 'calling', 'missed', 'done', 'cancelled'].includes(t.status))
  }
  snapshot(doc, '', 'guest', config, false)
  const result = sql(
    'START TRANSACTION; UPDATE q_hall SET payload=' +
      hex(doc) +
      ',settings=' +
      hex(config) +
      ",scheduled=TRUE WHERE id=1 AND settings IS NULL AND (payload IS NULL OR JSON_EXTRACT(payload,'$.revision')=0) AND NOT EXISTS(SELECT id FROM q_ticket);SELECT ROW_COUNT();COMMIT;",
  )
  assert.equal(result, '1', '目标已使用，拒绝覆盖')
  console.log('导入完成，启动后端后重建指标。号票数', doc.tickets.length)
} else throw Error('可选操作 backup、restore-new、import-v1')
