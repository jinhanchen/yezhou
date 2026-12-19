'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { test } = require('node:test')
require('../orbit/model.js')
require('../orbit/migrate.js')

const convert = raw => globalThis.YezhouMigration.convert(raw, { icons: new Map() })
const url = 'https://example.invalid/demo'
const logo = 'https://example.invalid/logo'
const png = fs.readFileSync(path.resolve(__dirname, '../orbit/orbit16.png'))
const site = (row, col) => ({ type: 'icon', name: '合成示例', url, logo, fill: [[row, col]] })
const page = { name: '同名页', icon: 'pager-grid' }
const fixture = () => ({
  pageSettings: [page, page],
  icons: [[site(2, 3), { type: 'fake', fill: [[2, 4]] }, site(5, 11)], []],
  bottomNavIcons: [{ ...site(0, 4), fill: [0, 4] }]
})

test('迁移保留同名页面、空白页、位置、重复网址和底栏', () => {
  const { data, stats } = convert(fixture())
  assert.deepEqual(OrbitStore.validate(data), data)
  assert.deepEqual(stats.perPage, [2, 0])
  assert.deepEqual(data.pages.map(p => p.name), [page.name, page.name])
  assert.deepEqual(data.pages[0].items.map(s => [s.url, s.slot]), [[url, 27], [url, 71]])
  assert.deepEqual(data.dock.map(s => s.url), [url])
})

test('仅投影导航字段，保留内嵌 PNG 和颜色，不复制其他资料', () => {
  const raw = fixture()
  const icon = 'data:image/png;base64,' + png.toString('base64')
  raw.extra = '忽略的资料'
  raw.icons[0][0].logo = icon
  raw.icons[0][2].logo = 'rgb(10,20,30)'
  raw.icons[0].push({ type: 'widget', name: '忽略的资料' })
  raw.bottomNavIcons[0].extra = '忽略的资料'
  const { data, stats } = convert(raw)
  assert.equal(data.pages[0].items[0].icon, icon)
  assert.equal(data.pages[0].items[1].bg, 'rgb(10,20,30)')
  assert.equal(stats.widgets, 1)
  assert.equal(stats.png, 1)
  assert.equal(stats.letters, 2)
  assert.ok(!JSON.stringify(data).includes('忽略的资料'))
  assert.ok(!JSON.stringify(data).includes(logo))
})

test('不接受缺页、无页面、位置重叠、越界、危险协议或页数超限的数据', () => {
  for (const invalid of [
    {}, { pageSettings: [], icons: [] }, { ...fixture(), icons: [[]] },
    { ...fixture(), bottomNavIcons: Array.from({ length: 6 }, (_, col) => site(0, col)) },
    { ...fixture(), icons: [[site(0, 0), site(0, 0)], []] },
    { ...fixture(), icons: [[site(0, 12)], []] },
    { ...fixture(), icons: [[{ ...site(1, 1), url: 'javascript:void(0)' }], []] },
    { pageSettings: Array(101).fill(page), icons: Array(101).fill([]) }
  ]) assert.throws(() => convert(invalid))
})

// 只在独立的临时目录中运行命令，所用图片来自项目本身。
function workspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'yezhou-test-'))
  t.after(() => {
    for (const name of fs.readdirSync(root)) fs.unlinkSync(path.join(root, name))
    fs.rmdirSync(root)
  })
  const file = name => path.join(root, name)
  const write = (name, data) => fs.writeFileSync(file(name), JSON.stringify(data))
  const read = name => JSON.parse(fs.readFileSync(file(name), 'utf8'))
  const run = (success, ...args) => {
    const result = spawnSync(process.execPath, [path.resolve(__dirname, '../tools/migrate.cjs'), ...args],
      { cwd: root, encoding: 'utf8', timeout: 10000 })
    if (result.error) throw result.error
    const log = result.stdout + result.stderr
    assert.equal(result.status, success ? 0 : 1, log)
    for (const value of [root, file('input.json'), url, logo, '合成示例', '同名页', 'input.json']) {
      assert.ok(!log.includes(value), '迁移日志不得显示本机路径、网址或名称')
    }
    if (!success) {
      assert.equal(result.stdout, '')
      assert.notEqual(result.stderr.trim(), '')
      return result.stderr
    }
    return JSON.parse(result.stdout)
  }
  const { pageSettings: settings, icons, bottomNavIcons: dock } = fixture()
  write('input.json', { settings, icons, dock, grid: [6, 12] })
  return { file, read, write, run }
}

test('命令行默认只核对，指定输出后生成可导入的备份，拒绝覆盖', t => {
  const { file, read, write, run } = workspace(t)
  const original = read('input.json')
  write('icons.json', { ignored: true })
  const check = run(true, 'input.json')
  assert.equal(check.written, false)
  assert.equal(check.png, 0)
  assert.deepEqual(check.perPage, [2, 0])
  assert.deepEqual(fs.readdirSync(path.dirname(file('input.json'))).sort(), ['icons.json', 'input.json'])
  assert.equal(run(true, 'input.json', 'output.json').written, true)
  const backup = read('output.json')
  assert.deepEqual(OrbitStore.validate(backup), backup)
  assert.match(run(false, 'input.json', path.resolve(__dirname, '../orbit/manifest.json')), /项目目录之外/)
  run(false, 'input.json', 'input.json')
  run(false, 'input.json', 'output.json')
  assert.deepEqual(read('input.json'), original)
  assert.deepEqual(read('output.json'), backup)
})

test('指定图标清单后，页面及底栏都可使用同一张本地 PNG', t => {
  const { file, read, write, run } = workspace(t)
  write('icons.json', [{ url: 'rgb(10, 20, 30)', file: null }, { url: logo, file: 'icon-001.png' }])
  fs.writeFileSync(file('icon-001.png'), png)
  const stats = run(true, 'input.json', 'backup.json', '--icons', 'icons.json')
  const data = OrbitStore.validate(read('backup.json'))
  assert.equal(stats.png, 3)
  for (const s of [...data.pages[0].items, ...data.dock]) {
    assert.equal(s.icon, 'data:image/png;base64,' + png.toString('base64'))
  }
})

test('拒绝目录穿越、绝对路径、伪图标、过大文件和损坏的 JSON，不留下输出', t => {
  const { file, write, run } = workspace(t)
  const reject = () => {
    run(false, 'input.json', 'out.json', '--icons', 'icons.json')
    assert.ok(!fs.existsSync(file('out.json')))
  }
  for (const name of ['../icon-001.png', '..\\icon-001.png', file('icon-001.png'), 'other.png']) {
    write('icons.json', [{ url: logo, file: name }])
    reject()
  }
  write('icons.json', [{ url: logo, file: 'icon-001.png' }])
  fs.writeFileSync(file('icon-001.png'), 'invalid')
  reject()
  fs.writeFileSync(file('icon-001.png'), Buffer.alloc(1024 * 1024 + 1))
  reject()
  fs.writeFileSync(file('input.json'), '{"合成示例":')
  run(false, 'input.json', 'out.json')
  assert.ok(!fs.existsSync(file('out.json')))
})

test('即使名称正确，图标也不能是链接', t => {
  const { file, write, run } = workspace(t)
  write('icons.json', [{ url: logo, file: 'icon-001.png' }])
  fs.writeFileSync(file('actual.png'), png)
  try {
    fs.symlinkSync(file('actual.png'), file('icon-001.png'), 'file')
  } catch (err) {
    if (err.code !== 'EPERM') throw err
    fs.linkSync(file('actual.png'), file('icon-001.png'))
  }
  run(false, 'input.json', '--icons', 'icons.json')
})
