'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
const { Script } = require('node:vm')

const extension = path.resolve(__dirname, '../orbit')
const read = file => fs.readFileSync(path.join(extension, file), 'utf8').replace(/^\uFEFF/, '')
require('../orbit/model.js')
const store = globalThis.OrbitStore

function initial() {
  const match = read('initial.js').match(/^\s*window\.orbitSeed\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)
  assert.ok(match, '初始布局应只包含一个 JSON 对象')
  return JSON.parse(match[1])
}

function site(slot) {
  return { id: 'item-' + slot, name: '示例 ' + slot, url: 'https://example.invalid/' + slot, slot }
}

test('新标签页入口、后台脚本、样式和图标均可从扩展目录读取', () => {
  const manifest = JSON.parse(read('manifest.json'))
  assert.equal(manifest.manifest_version, 3)
  const html = read(manifest.chrome_url_overrides.newtab)
  const refs = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)]
    .map(match => match[1])
  assert.ok(refs.includes('initial.js') && refs.includes('model.js') && refs.includes('app.js'))
  for (const file of new Set([...refs, manifest.background.service_worker, ...Object.values(manifest.icons)])) {
    assert.match(file, /^[\w/-]+\.\w+$/)
    assert.ok(fs.statSync(path.join(extension, file)).size > 0)
    if (file.endsWith('.js')) new Script(read(file), { filename: file })
  }
})

test('默认不授予网站访问、通知和本机通信权限', () => {
  const manifest = JSON.parse(read('manifest.json'))
  assert.deepEqual(manifest.host_permissions ?? [], [])
  assert.deepEqual([...manifest.permissions].sort(), ['alarms', 'favicon', 'geolocation'])
  assert.deepEqual([...manifest.optional_permissions].sort(), ['nativeMessaging', 'notifications'])
})

test('首次打开只有一个空白主页，没有预填数据或个人壁纸', () => {
  const data = store.validate(initial())
  assert.equal(data.pages.length, 1)
  const [home] = data.pages
  assert.equal(home.id, 'home')
  assert.equal(home.name, '主页')
  assert.equal(home.items.length, 0)
  assert.equal(home.widgets.length, 0)
  assert.equal(home.folders?.length ?? 0, 0)
  assert.equal(data.dock.length, 0)
  assert.equal(data.prefs.photo.length, 0)
})

test('图片校验拒绝错误填充、非法字符、异常尺寸和超限数据', () => {
  const data = initial()
  const item = site(0)
  data.pages[0].items = [item]
  const png = fs.readFileSync(path.join(extension, 'orbit16.png'))
  const encoded = png.toString('base64')
  const check = s => {
    item.icon = 'data:image/png;base64,' + s
    return store.validate(data)
  }
  assert.equal(check(encoded).pages[0].items[0].icon, item.icon)
  for (const bad of [' ', '=', '!', '中', '\n', '\u0000']) {
    assert.throws(() => check(encoded.slice(0, 45) + bad + encoded.slice(46)))
  }
  for (const bad of [encoded + '=', encoded + 'A===', encoded.slice(0,-4)]) assert.throws(() => check(bad))
  const large = Buffer.from(png)
  large.writeUInt32BE(4097, 16)
  assert.throws(() => check(large.toString('base64')), /4096/)
  assert.throws(() => check(encoded.slice(0,40) + 'A'.repeat(1400000) + encoded.slice(40)))
  item.icon = ''
  const jpeg = fs.readFileSync(path.join(extension, 'wallpapers/thumbs/summit.jpg'))
  data.prefs.photo = 'data:image/jpeg;base64,' + jpeg.toString('base64')
  store.validate(data)
  data.prefs.photo = data.prefs.photo.slice(0, -4)
  assert.throws(() => store.validate(data))
  data.prefs.photo = ''
  data.pages[0].widgets = [{id:'album', kind:'album', name:'照片', slot:1, span:1, photos:['']}]
  assert.throws(() => store.validate(data))
})

test('导出 JSON 保留文件夹和图标，书签 HTML 转义名称和网址', () => {
  const data = initial()
  const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(extension, 'orbit16.png')).toString('base64')
  const item = { ...site(0), icon, name: 'A < B', url: 'https://example.invalid/?a=1&b=2' }
  data.pages[0].folders = [{ id: 'group', name: '甲 & 乙', slot: 0, items: [item] }]
  const saved = store.validate(data)
  const restored = store.validate(JSON.parse(JSON.stringify(saved)))
  assert.deepEqual(restored, saved)
  assert.equal(restored.pages[0].folders[0].items[0].icon, icon)
  const html = store.bookmarks(restored)
  assert.ok(html.includes('<H3>甲 &amp; 乙</H3>'))
  assert.ok(html.includes('A &lt; B'))
  assert.ok(html.includes('a=1&amp;b=2'))
  assert.ok(html.includes('ICON="' + icon + '"'))
})

test('移出优先填本页，满页顺延，最后一个网站接替原文件夹', () => {
  const { pages } = initial()
  const [first] = pages
  pages.push({ ...first, id: 'second', items: [] })
  first.items = Array.from({ length: 70 }, (_, i) => site(i))
  const children = [site(70), site(71), site(72)]
  store.placeFolder(first, { id: 'group', name: '示例', items: children }, 70)
  assert.equal(store.releaseSite(pages, 0, 'group', 'item-70'), 0)
  assert.equal(first.items.at(-1).slot, 71)
  assert.deepEqual(first.folders[0].items.map(s => s.slot), [0,1])
  assert.equal(store.free(first), -1)
  assert.equal(store.releaseSite(pages, 0, 'group', 'item-71'), 1)
  assert.equal(pages[1].items[0].id, 'item-71')
  assert.equal(pages[1].items[0].slot, 0)
  assert.equal(first.folders?.length ?? 0, 0)
  assert.deepEqual(first.items.find(s => s.slot === 70), {...site(72), slot:70})
})

test('指定空格与跨页释放保留网站资料和原位，不改变其他文件夹', () => {
  const {pages} = initial()
  const page = pages[0]
  const photo = 'data:image/png;base64,' + fs.readFileSync(path.join(extension,'orbit16.png')).toString('base64')
  const member = {...site(1), icon:photo, origin:'upload'}
  const other = {id:'other', name:'其他', slot:1, items:[site(3)]}
  page.folders = [other, {id:'group', name:'示例', slot:52, items:[site(0),member]}]
  pages.push({...page, id:'second', folders:[], items:[site(5)]})
  assert.equal(store.releaseSite(pages,0,'group','item-0',100,1,60), 1)
  assert.deepEqual(page.folders, [other])
  assert.deepEqual(page.items, [{...member,slot:52}])
  assert.deepEqual(pages[1].items, [site(5),{...site(0),slot:60}])
})

test('旧单项文件夹仅在主动移出时解散，满页仍能原位释放，也能指定其他页', () => {
  const seed = initial()
  const home = seed.pages[0]
  home.items = Array.from({length:71}, (_,i)=>site(i))
  home.folders = [{id:'old', name:'旧文件夹', slot:71, items:[{...site(71), slot:0}]}]
  const {pages} = store.validate(seed)
  assert.equal(pages[0].folders[0].items.length,1)
  assert.equal(store.releaseSite(pages,0,'old','item-71',1),0)
  assert.equal(pages[0].folders?.length ?? 0,0)
  assert.equal(pages[0].items.at(-1).slot,71)
  const other = {id:'second', name:'第二页', icon:'pager-home', items:[], widgets:[]}
  assert.equal(store.releaseSite([home,other],0,'old','item-71',2,1,30),1)
  assert.deepEqual(other.items,[{...site(71),slot:30}])
  assert.equal(home.folders?.length ?? 0,0)
})

test('拖放不覆盖大组件，满页不能再新建时保留文件夹和所有成员', () => {
  const {pages} = initial()
  const page = pages[0]
  page.widgets = [{slot:0, span:4, name:'跨行组件'}]
  page.folders = [{id:'group', name:'示例', slot:4, items:[site(0), site(1)]}]
  assert.deepEqual(store.releaseTarget(pages,0,14), {to:0,slot:5})
  assert.deepEqual(store.releaseTarget(pages,0,63), {to:0,slot:63})
  for (let slot = 5; slot < 72; slot++) if (slot < 12 || slot > 15) page.items.push(site(slot))
  const before = structuredClone(pages)
  assert.throws(() => store.releaseSite(pages,0,'group','item-0',1), /上限/)
  assert.deepEqual(pages, before)
  assert.equal(store.releaseSite(pages,0,'group','item-0',2), 1)
  assert.deepEqual(pages[1].items, [site(0)])
  assert.equal(page.items.find(s => s.slot === 4).id,'item-1')
})

test('恢复布局拒绝重叠格位、非网页协议、程序路径和定位坐标', () => {
  const data = initial()
  const [page] = data.pages
  page.items = [site(0), { ...site(1), slot: 0 }]
  assert.throws(() => store.validate(data))
  page.items = [{ ...site(0), url: 'data:text/plain,example' }]
  assert.throws(() => store.validate(data))
  page.items = []
  for (const [kind, extra] of [['app', { path: 'example.exe' }], ['map', { latitude: 0 }]]) {
    page.widgets = [{ kind, id: 'widget', name: '示例', slot: 0, span: 1 }]
    store.validate(data)
    Object.assign(page.widgets[0], extra)
    assert.throws(() => store.validate(data))
  }
})

test('小组件保留尺寸与取景，网站只能放进空格', () => {
  const data = initial()
  const page = data.pages[0]
  const frame = {cols: 2, rows: 2, x: 50, y: 50}
  const note = {id: 'note', kind: 'note', slot: 0, span: 1, text: '示例', name: '便签', frame}
  page.widgets = [note]
  assert.equal(store.free(page), 2)
  assert.equal(store.free(page, {cols: 3, rows: 2}), 2)
  assert.deepEqual(store.validate(data).pages[0].widgets[0].frame, frame)
  for (const slot of [0, 1, 12, 13]) {
    page.items = [site(slot)]
    assert.throws(() => store.validate(data))
  }
  page.items = []
  for (const slot of [11, 60, 71]) {
    note.slot = slot
    assert.throws(() => store.validate(data))
  }
  note.slot = 0
  for (const bad of [{cols: 13}, {rows: 7}, {cols: 0}, {rows: 0}, {cols: 1.5}, {x: -1}, {y: 101}, {y: NaN}, {latitude: 0}]) {
    note.frame = {...frame, ...bad}
    assert.throws(() => store.validate(data))
  }
  delete note.frame
  assert.deepEqual(store.frameOf(store.validate(data).pages[0].widgets[0]), {cols: 1, rows: 1, x: 50, y: 50})
})

test('便签与相册支持整页 12 × 6，不覆盖旁边的图标，导入后保留取景', () => {
  const data = initial()
  const [page] = data.pages
  const photo = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(extension, 'wallpapers/thumbs/summit.jpg')).toString('base64')
  for (const entry of [{kind: 'note', text: '示例'}, {kind: 'album', photos: [photo]}]) {
    assert.deepEqual(store.frameLimit(entry.kind), {cols: 12, rows: 6})
    const widget = {...entry, id: 'widget', name: '示例', slot: 0, span: 1}
    page.widgets = [widget]
    for (let cols = 1; cols <= 12; cols++) {
      for (let rows = 1; rows <= 6; rows++) {
        widget.frame = {cols, rows, x: 17, y: 83}
        assert.deepEqual(store.validate(data).pages[0].widgets[0], widget)
      }
    }
    assert.deepEqual(store.validate(JSON.parse(JSON.stringify(data))).pages[0].widgets[0], widget)
    assert.equal(store.free(page), -1)
    page.items = [site(71)]
    assert.throws(() => store.validate(data), /重叠/)
    page.items = []
    widget.slot = 1
    assert.throws(() => store.validate(data), /页面边界/)
    assert.equal(store.resizeStart(page, widget, widget.frame), 0)
  }
})

test('地图和时钟最多占用 4 × 3，本机应用仍只占一个格位', () => {
  const data = initial()
  for (const entry of [{kind: 'map'}, {kind: 'alarm', time: '08:30', enabled: false}]) {
    assert.deepEqual(store.frameLimit(entry.kind), {cols: 4, rows: 3})
    const frame = {cols: 4, rows: 3, x: 50, y: 50}
    const widget = {...entry, id: 'widget', name: '示例', slot: 0, span: 1, frame}
    data.pages[0].widgets = [widget]
    assert.deepEqual(store.validate(data).pages[0].widgets[0], widget)
    for (const bad of [{cols: 5}, {rows: 4}]) {
      widget.frame = {...frame, ...bad}
      assert.throws(() => store.validate(data), /尺寸/)
    }
  }
  data.pages[0].widgets = [{kind: 'app', id: 'widget', name: '示例', slot: 0, span: 1, frame: {cols: 2, rows: 2, x: 50, y: 50}}]
  assert.throws(() => store.validate(data))
})

test('靠近边缘时可以向上或向左放大，有其他图标时不覆盖', () => {
  const note = {id: 'note', slot: 58, span: 1, frame: {cols: 2, rows: 2, x: 50, y: 50}}
  const page = {items: [], widgets: [note]}
  assert.equal(store.resizeStart(page, note, {cols: 4, rows: 3}), 44)
  assert.equal(store.resizeStart(page, note, {cols: 1, rows: 1}), 58)
  page.items = [site(44)]
  assert.equal(store.resizeStart(page, note, {cols: 4, rows: 3}), -1)
  assert.equal(store.dockLimit, 5)
})

test('整块移动会避开邻居，边缘回退和互换都检查完整占位', () => {
  const note = {id:'note', slot:0, span:1, frame:{cols:4, rows:3}}
  const page = {items:[], widgets:[note]}
  assert.equal(store.moveStart(page, note, 1), 1)
  assert.equal(store.moveStart(page, note, 71), 44)
  assert.equal(store.frameSlots(44, note.frame).length, 12)
  page.items = [site(44)]
  assert.equal(store.moveStart(page, note, 71), -1)
  assert.equal(store.moveStart(page, note, 44), 44)
  page.items.push(site(45))
  assert.equal(store.moveStart(page, note, 44), -1)
  assert.equal(note.slot, 0)
  assert.deepEqual(page.items.map(s => s.slot), [44,45])
})

test('每张摄影壁纸都有 1920 和 3840 像素宽的本地版本', () => {
  for (const name of Object.keys(store.walls.photo)) {
    if (name === 'still') continue // 地球使用单独的 earth.webp
    for (const [folder,width] of [['medium',1920],['',3840]]) {
      const file = fs.readFileSync(path.join(extension, 'wallpapers', folder, name+'.webp'))
      assert.equal(file.toString('ascii', 8, 16), 'WEBPVP8 ')
      assert.equal(file.readUInt16LE(26) & 0x3fff, width)
    }
  }
})

test('兼容旧每日闹钟、时钟表盘和数字倒计时，拒绝无效时长', () => {
  const data = initial()
  const base = {id: 'clock', name: '时钟', kind: 'alarm', slot: 0, span: 1, enabled: false, time: '08:00'}
  const validate = widget => {
    data.pages[0].widgets = [widget]
    return store.validate(data).pages[0].widgets[0]
  }
  const timer = {...base, mode: 'timer', style: 'digital', seconds: 60, remaining: 42, deadline: 0}
  for (const w of [base, {...base, enabled: true}, {...base, mode: 'clock', style: 'analog'}, timer]) {
    assert.deepEqual(validate(w), w)
  }
  for (const bad of [{seconds: 0}, {remaining: 61}, {deadline: -1}, {style: 'both'}, {enabled: true}, {mode: 'clock'}]) {
    assert.throws(() => validate({...timer, ...bad}))
  }
})

test('动态壁纸配置和资源可离线使用', () => {
  const data = initial()
  for (const wall of ['sakura', 'raincity', 'whale', 'lanterns', 'moonsea']) {
    assert.ok(Object.hasOwn(store.walls.live, wall))
    data.prefs.wall = wall
    assert.equal(store.validate(data).prefs.wall, wall)
    for (const file of [wall + '.webp', 'thumbs/' + wall + '.jpg']) {
      assert.ok(fs.statSync(path.join(extension, 'wallpapers', file)).size > 0)
    }
  }
})

test('场景渲染所需的本地视频和空街背景均已包含', () => {
  const files = ['whale-swim.webm', 'raincity-clear.webp']
  for (const file of files) {
    assert.ok(read('motion.js').includes('wallpapers/' + file))
    assert.ok(fs.statSync(path.join(extension, 'wallpapers', file)).size > 100000)
  }
})
