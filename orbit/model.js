// 本地导航数据。只把经过校验的字段交给界面或写入 IndexedDB。
;(() => {
  'use strict'
  const MiB = 1024 * 1024
  const controls = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u

  function check(ok, message = '备份格式不正确，请选择页舟或原 Orbit 导出的 JSON 文件。') {
    if (!ok) throw new Error(message)
  }

  function href(input) {
    const error = '请输入完整的 HTTP 或 HTTPS 网址，网址中不能包含账号和密码。'
    check(typeof input === 'string' && input.length <= 8192 && !controls.test(input), error)
    let value = input.trim()
    check(value && !value.includes('\\'), error)
    if (!/^https?:\/\//i.test(value)) {
      const local = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?=[:/?#]|$)/i.test(value)
      // 允许 example.org:8080 这类带端口的地址，但不将任意协议当成域名。
      const domainPort = /^[^:/?#@]+\.[^:/?#@]+:\d+(?:[/?#]|$)/.test(value)
      check(!/^[a-z][a-z\d+.-]*:/i.test(value) || local || domainPort, error)
      value = (local ? 'http://' : 'https://') + value
    }
    const authority = value.split(/[/?#]/)[2]
    check(authority && !authority.includes('@'), error)
    let parsed
    try { parsed = new URL(value) } catch { throw new Error(error) }
    check(['http:', 'https:'].includes(parsed.protocol) && !parsed.username && !parsed.password, error)
    return parsed.href
  }

  function fields(value, names) {
    check(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype)
    const allowed = names.split(' ')
    for (const key of Reflect.ownKeys(value)) {
      check(allowed.includes(key) && Object.hasOwn(Object.getOwnPropertyDescriptor(value, key), 'value'))
    }
    return Object.assign(Object.create(null), value)
  }

  function list(value, min, max) {
    check(Array.isArray(value) && value.length >= min && value.length <= max, '导览页或图标数量不符合要求。')
    return Array.from(value)
  }

  function color(value) {
    if (/^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(value)) return true
    const rgb = /^(rgb|rgba)\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+|1\.0+)\s*)?\)$/i.exec(value)
    return Boolean(rgb && (rgb[1].length === 4) === (rgb[5] !== undefined) &&
      rgb.slice(2, 5).every(n => Number(n) <= 255))
  }

  const base64 = new Uint8Array(128)
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/') base64[c.charCodeAt(0)] = 1

  function image(value, type, limit) {
    if (value === '') return
    const error = '图标必须为 1 MB 以内的 PNG，壁纸必须为 8 MB 以内的 JPEG。'
    const prefix = 'data:image/' + type + ';base64,'
    check(typeof value === 'string' && value.startsWith(prefix), error)
    const encoded = value.slice(prefix.length)
    // 校验整段 Base64 的字符、填充及字节数。只需解码头尾即可检查格式和尺寸。
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0
    const length = encoded.length / 4 * 3 - padding
    check(encoded.length % 4 === 0 && length > 0 && length <= limit, error)
    for (let i = 0, n = encoded.length - padding; i < n; i++) {
      if (!base64[encoded.charCodeAt(i)]) throw new Error(error)
    }
    const bytes = atob(encoded.slice(0, 32))
    const end = atob(encoded.slice(-16))
    if (type === 'png') {
      check(bytes.startsWith('\x89PNG\r\n\x1a\n\x00\x00\x00\x0dIHDR') &&
        end.endsWith('IEND\xae\x42\x60\x82'), error)
      for (const offset of [16, 20]) {
        const size = bytes.slice(offset, offset + 4)
        check(size.startsWith('\0\0'), error)
        const pixels = size.charCodeAt(2) * 256 + size.charCodeAt(3)
        check(pixels > 0 && pixels <= 4096, '图标边长不能超过 4096 像素。')
      }
    } else {
      check(bytes.startsWith('\xff\xd8\xff') && end.endsWith('\xff\xd9'), error)
    }
  }

  function slot(index, total) {
    check(Number.isInteger(index) && index >= 0 && index < total, '图标位置超出了页面范围。')
  }

  const bySlot = (a, b) => a.slot - b.slot
  const folderLimit = 500
  const pageLimit = 100
  const transitions = Object.freeze({slide:'横滑', push:'纵推', zoom:'缩放', cube:'立方体'})
  // 界面和备份校验共用这份清单。旧版配色和插画的编号继续有效。
  const walls = Object.freeze({
    photo: Object.freeze({
      summit:'日照金山', boreal:'极光松林', kyoto:'京都暮色', alpine:'翡翠湖',
      milky:'雪峰星河', woods:'林间落日', neon:'霓虹街角', shore:'粉沙海岸',
      petals:'花海晚霞', ice:'雪山长湖', mesa:'红岩荒原', still:'静态地球'
    }),
    live: Object.freeze({
      motion:'动态地球', meteors:'流星雨', polar:'极光夜', fireflies:'萤火森林', snow:'湖畔飘雪',
      sakura:'樱风古塔', raincity:'霓虹夜雨', whale:'鲸游深蓝', lanterns:'云海天灯', moonsea:'银月潮汐'
    }),
    art: Object.freeze({
      aurora:'极光', dusk:'暮色山峦', tide:'深蓝海浪', desert:'沙丘', forest:'云雾森林',
      cosmos:'星云', silk:'流光', lake:'月夜湖泊', plain:'深海蓝'
    })
  })

  function frameLimit(kind) {
    return kind === 'note' || kind === 'album' ? {cols: 12, rows: 6} : {cols: 4, rows: 3}
  }

  // 旧版助手和普通小组件共享同一个 12 × 6 占位计算。
  function frameOf(widget) {
    if (widget?.span === 4) return {cols: 4, rows: 2}
    return widget?.frame || {cols: 1, rows: 1, x: 50, y: 50}
  }

  function frameSlots(start, {cols, rows}) {
    if (!Number.isInteger(start) || start < 0 || start % 12 + cols > 12 || Math.floor(start / 12) + rows > 6) return []
    return Array.from({length: cols * rows}, (_, i) => start + Math.floor(i / cols) * 12 + i % cols)
  }

  function occupied(page, total = 72, skip) {
    const taken = new Set()
    function add(index) {
      slot(index, total)
      check(!taken.has(index), '图标、文件夹或小组件的位置重叠，请检查备份。')
      taken.add(index)
    }
    for (const item of page.items) add(item.slot)
    // 旧版大文件夹只记录左上角，无需迁移数据就能释放周围的三格。
    for (const folder of page.folders || []) add(folder.slot)
    for (const widget of page.widgets || []) {
      if (skip && widget.id === skip) continue
      const cells = frameSlots(widget.slot, frameOf(widget))
      check(cells.length, '小组件超出了页面边界。')
      cells.forEach(add)
    }
    return taken
  }

  function free(page, frame) {
    const used = occupied(page)
    for (let i = 0; i < 72; i++) {
      if (used.has(i)) continue
      if (!frame) return i
      const cells = frameSlots(i, frame)
      if (cells.length && cells.every(n => !used.has(n))) return i
    }
    return -1
  }

  // 靠近右侧或底部时，也能向左、向上扩展。优先留在原地，永不挤走其他内容。
  function resizeStart(page, widget, frame) {
    const used = occupied(page, 72, widget.id)
    const x = widget.slot % 12, y = Math.floor(widget.slot / 12)
    for (let d = 0; d <= frame.cols + frame.rows - 2; d++) {
      for (let dx = 0; dx <= d; dx++) {
        const dy = d - dx
        if (dx >= frame.cols || dy >= frame.rows || dx > x || dy > y) continue
        const start = widget.slot - dx - 12 * dy
        const cells = frameSlots(start, frame)
        if (cells.length && cells.every(n => !used.has(n))) return start
      }
    }
    return -1
  }

  // 同页移动时释放自己的占位。交换位置也要检查双方的完整矩形。
  function moveStart(page, widget, slot) {
    const frame = frameOf(widget)
    const target = page.items.find(x => x.slot === slot) || page.folders?.find(x => x.slot === slot) ||
      page.widgets.find(x => x.slot === slot)
    if (!target || target === widget) return resizeStart(page, {id: widget.id, slot}, frame)
    const dest = frameSlots(slot, frame)
    const back = frameSlots(widget.slot, frameOf(target))
    if (!dest.length || !back.length) return -1
    const used = occupied(page, 72, widget.id)
    for (const n of frameSlots(slot, frameOf(target))) used.delete(n)
    for (const n of dest) if (used.has(n)) return -1
    return back.every(n => !used.has(n) && !dest.includes(n)) ? slot : -1
  }

  function normalizeFolder(folder) {
    check(folder.items.length <= folderLimit, '一个文件夹最多放 500 个网站。')
    folder.items.forEach((site, i) => { site.slot = i })
  }

  // 仅在成员移出后收尾。读入旧备份、改名以及换图标都不改变原有单项文件夹。
  function afterMemberRemoved(page, folder) {
    if (folder.items.length !== 1) return normalizeFolder(folder)
    const [last] = folder.items
    last.slot = folder.slot
    page.folders = page.folders.filter(f => f !== folder)
    page.items.push(last)
    page.items.sort(bySlot)
  }

  function releaseTarget(pages, index, preferred, folder) {
    check(Number.isInteger(index) && index >= 0 && index < pages.length, '目标页不存在。')
    if (Number.isInteger(preferred) && preferred >= 0 && preferred < 72 &&
        !occupied(pages[index]).has(preferred)) return {to:index, slot:preferred}
    // 旧版可能留下单项文件夹。主动移出时可复用原格，即使页面已满。
    if (folder?.items.length === 1 && pages[index].folders?.includes(folder)) return {to:index, slot:folder.slot}
    for (let to = index; to < pages.length; to++) {
      const slot = free(pages[to])
      if (slot >= 0) return {to, slot}
    }
    return {to:pages.length, slot:0}
  }

  // 预览和提交共用选位逻辑。确认能放下再修改副本，原文件夹的位置留给最后一项。
  function releaseSite(pages, index, folderId, siteId, maxPages = pageLimit, target = index, preferred) {
    const folder = pages[index]?.folders?.find(f => f.id === folderId)
    const member = folder?.items.findIndex(s => s.id === siteId)
    check(member != null && member >= 0, '找不到这个网站，请重新打开文件夹。')
    const {to, slot} = releaseTarget(pages, target, preferred, folder)
    if (to === pages.length) {
      check(to < Math.min(maxPages, pageLimit), '已达到导览页上限，请先腾出空位。网站仍在文件夹内。')
      pages.push({id: crypto.randomUUID(), name: '新页面 ' + (to + 1), icon: 'pager-grid', items: [], widgets: []})
    }
    const dest = pages[to]
    const [site] = folder.items.splice(member, 1)
    if (folder.items.length) afterMemberRemoved(pages[index], folder)
    else pages[index].folders = pages[index].folders.filter(f => f !== folder)
    site.slot = slot
    dest.items.push(site)
    dest.items.sort(bySlot)
    return to
  }

  // 调用方先移出已选网站或完成换位。优先使用落点，再按选择顺序使用成员腾出的格位。
  function placeFolder(page, folder, preferred = -1) {
    const taken = occupied(page)
    const vacant = i => Number.isInteger(i) && i >= 0 && i < 72 && !taken.has(i)
    const target = vacant(preferred) ? preferred : folder.items.find(site => vacant(site.slot))?.slot ?? free(page)
    check(target >= 0, '本页已满，请先腾出一个空位。')
    normalizeFolder(folder)
    folder.slot = target
    page.items.sort(bySlot)
    page.folders = [...(page.folders || []), folder].sort(bySlot)
    return target
  }

  function validate(input) {
    const raw = fields(input, 'format version captured grid pages dock prefs')
    const { format, version, captured, grid } = raw
    check(format === 'Orbit' && version === 1, '不支持这个备份版本，请选择 Orbit v1 文件。')
    check(typeof captured === 'string' &&
      /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)$/.test(captured) &&
      Number.isFinite(Date.parse(captured)) &&
      new Date(captured.slice(0, 10)).toISOString().startsWith(captured.slice(0, 10)), '备份时间无效。')
    check(Array.isArray(grid) && grid.length === 2 && grid[0] === 6 && grid[1] === 12, '此版本使用 6 行 12 列布局。')
    const siteIds = new Set()
    const pageIds = new Set()
    const folderIds = new Set()
    const widgetIds = new Set()
    let remaining = 32 * MiB
    function count(str) {
      remaining -= str.length
      check(remaining >= 0, '备份内容超过 32 MB。')
      return str
    }
    function text(str, max, optional = false) {
      check(typeof str === 'string' && str.length <= max && (optional || str.trim()) && !controls.test(str),
        '名称、网址或图片字段为空、过长或包含无效字符。')
      return count(str)
    }
    function picture(str, type, limit) {
      image(str, type, limit)
      return count(str)
    }
    function unique(id, ids) {
      check(/^[a-z\d_-]+$/i.test(text(id, 96)) && !ids.has(id) &&
        !['prototype', 'constructor', '__proto__'].includes(id), '导览页、文件夹或网站编号无效或重复。')
      ids.add(id)
    }
    function item(value) {
      const { id, name, url, slot, icon = '', bg = '', logo = '', origin = '' } =
        fields(value, 'id name url slot icon bg logo origin')
      unique(id, siteIds)
      text(name, 512)
      href(text(url, 8192))
      picture(icon, 'png', MiB)
      check(!text(bg, 96, true) || color(bg), '图标背景色无效。')
      if (text(logo, 8192, true) && !color(logo)) {
        check(/^https?:\/\//i.test(logo), '原图标地址无效。')
        href(logo)
      }
      check(['', 'text', 'original', 'site', 'alternate', 'letter', 'upload'].includes(origin), '图标来源无效。')
      return { id, name, url, slot, icon, bg, logo, origin }
    }
    function widget(value) {
      if (value?.kind !== undefined) {
        const { id, name, slot, span, kind } = value
        unique(id, widgetIds)
        text(name, 128)
        check(span === 1 && ['note','album','map','alarm','app'].includes(kind), '小组件类型或大小无效。')
        const allowed = {note:'text',album:'photos',alarm:'time enabled mode style seconds remaining deadline',map:'',app:''}
        fields(value, ('id name slot span kind ' + allowed[kind] + (kind === 'app' ? '' : ' frame')).trim())
        // 本机程序路径、启动授权和定位坐标都不属于可导入的布局。
        const result = {id, name, slot, span, kind}
        if (value.frame !== undefined) {
          const {cols, rows, x, y} = fields(value.frame, 'cols rows x y')
          const limit = frameLimit(kind)
          check(Number.isInteger(cols) && cols >= 1 && cols <= limit.cols &&
            Number.isInteger(rows) && rows >= 1 && rows <= limit.rows, '小组件尺寸超出范围。')
          check([x, y].every(v => Number.isFinite(v) && v >= 0 && v <= 100), '相册取景位置无效。')
          result.frame = {cols, rows, x, y}
        }
        if (kind === 'note') {
          check(typeof value.text === 'string', '便签内容无效。')
          text(value.text.replace(/[\t\r\n]/g, ' '), 4000, true)
          result.text = value.text
        } else if (kind === 'album') {
          result.photos = list(value.photos, 1, 9).map(src => {
            check(src !== '')
            return picture(src, 'jpeg', MiB / 2)
          })
        } else if (kind === 'alarm') {
          check(typeof value.time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value.time)
            && typeof value.enabled === 'boolean', '闹钟时间或开关无效。')
          result.time = value.time
          result.enabled = value.enabled
          const {mode, style, seconds, remaining, deadline} = value
          if (mode !== undefined) {
            check(['daily','clock','timer'].includes(mode), '时钟模式无效。')
            check(mode === 'daily' || !value.enabled, '仅每日闹钟可以启用每日提醒。')
            result.mode = mode
          }
          if (style !== undefined) {
            check(['both','analog','digital'].includes(style), '时钟样式无效。')
            result.style = style
          }
          if (mode === 'timer') {
            check(style !== 'both', '倒计时仅支持环形或数字样式。')
            check(Number.isInteger(seconds) && seconds >= 1 && seconds <= 86399 &&
              Number.isInteger(remaining) && remaining >= 1 && remaining <= seconds &&
              Number.isSafeInteger(deadline) && deadline >= 0 && deadline <= 8640000000000000,
              '倒计时数据无效。')
            Object.assign(result, {seconds, remaining, deadline})
          } else {
            check(seconds === undefined && remaining === undefined && deadline === undefined, '只有倒计时可以包含计时数据。')
          }
        }
        return result
      }
      const { name, slot, span } = fields(value, 'name slot span')
      text(name, 128)
      check(span === 4 || span === 1, '小组件尺寸无效。')
      return { name, slot, span }
    }
    function folder(value) {
      const { id, name, slot, items } = fields(value, 'id name slot items')
      unique(id, folderIds)
      text(name, 128)
      const children = list(items, 0, folderLimit).map(item)
      occupied({items: children}, folderLimit)
      return { id, name, slot, items: children.sort(bySlot) }
    }
    const pages = list(raw.pages, 1, pageLimit).map(value => {
      const { id, name, icon, items, widgets = [], folders = [] } = fields(value, 'id name icon items widgets folders')
      unique(id, pageIds)
      text(name, 128)
      check(/^pager-[a-z0-9-]+$/.test(text(icon, 48)), '导览页图标无效。')
      const page = { id, name, icon, items: list(items, 0, 72).map(item), widgets: list(widgets, 0, 72).map(widget) }
      const groups = list(folders, 0, 72).map(folder)
      if (groups.length) page.folders = groups.sort(bySlot)
      occupied(page)
      return page
    })
    const dock = list(raw.dock, 0, 12).map(item)
    occupied({ items: dock }, 12)
    for (const id of folderIds) check(!siteIds.has(id) && !pageIds.has(id), '文件夹编号与网站或导览页重复。')
    const { engine, ai, wall, photo, remember, newTab, transparency=0, blur=0, transition='slide' } =
      fields(raw.prefs, 'engine ai wall photo remember newTab transparency blur transition')
    check(['google', 'bing', 'baidu', 'duck'].includes(engine) &&
      ['chatgpt', 'deepseek', 'gemini'].includes(ai) &&
      typeof wall === 'string' && (wall === 'custom' || Object.values(walls).some(group => Object.hasOwn(group, wall))) &&
      typeof remember === 'boolean' && typeof newTab === 'boolean', '搜索、壁纸或打开方式设置无效。')
    picture(photo, 'jpeg', 8 * MiB)
    check(wall !== 'custom' || photo, '自定义壁纸缺少图片。')
    const prefs = { engine, ai, wall, photo, remember, newTab }
    check(Number.isInteger(transparency) && transparency >= 0 && transparency <= 100, '背景透明度应为 0 到 100 之间的整数。')
    if (transparency) prefs.transparency = transparency
    check(Number.isInteger(blur) && blur >= 0 && blur <= 24, '背景模糊度应为 0 到 24 之间的整数。')
    check(typeof transition === 'string' && Object.hasOwn(transitions, transition), '翻页方式无效。')
    if (blur) prefs.blur = blur
    if (transition !== 'slide') prefs.transition = transition
    return { format, version, captured, grid: [6, 12], pages, dock, prefs }
  }

  function connect() {
    return new Promise((resolve, reject) => {
      let request
      try { request = indexedDB.open('OrbitNavigation', 1) }
      catch { reject(new Error('无法打开本地存储，请检查浏览器设置。')); return }
      let blocked = false
      request.onupgradeneeded = () => request.result.createObjectStore('layout')
      request.onblocked = () => {
        blocked = true
        reject(new Error('本地数据库正在使用，请关闭其他导航标签页再重试。'))
      }
      request.onerror = () => reject(new Error('无法读取本地数据库。'))
      request.onsuccess = () => {
        if (blocked) request.result.close()
        else resolve(request.result)
      }
    })
  }

  // 版本核对和写入使用同一读写事务，两个标签页不能同时覆盖同一版本。
  async function transact(seed, next, expected, prior = null, key = 'current', binding = null) {
    const db = await connect()
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('layout', next ? 'readwrite' : 'readonly')
        const store = tx.objectStore('layout')
        const request = store.get(key)
        let result, failure
        tx.oncomplete = () => resolve(result)
        tx.onabort = () => reject(failure || new Error('存储操作失败，请检查本地剩余空间。'))
        request.onsuccess = () => {
          try {
            if (key.startsWith('launcher:')) {
              result = request.result
              if (expected !== undefined) {
                const current = store.get('current')
                current.onsuccess = () => {
                  if ((current.result?.rev ?? 0) !== expected) {
                    failure = new Error('导航已在其他标签页更新，请刷新后再操作。')
                    tx.abort()
                  }
                }
              }
              return
            }
            if (key === 'beforeRestore') {
              result = request.result === undefined ? null : validate(request.result)
              return
            }
            const record = request.result === undefined ? { rev: 0, data: seed } : request.result
            check(record && Number.isSafeInteger(record.rev) && record.rev >= 0, '本地版本号无效。')
            if (!next) {
              result = { data: validate(record.data), rev: record.rev }
              return
            }
            check(record.rev === expected, '其他标签页已更新导航，请刷新后重试。')
            result = record.rev + 1
            // 在同一事务内保留恢复前的完整导航，普通编辑不会覆盖这个版本。
            if (prior !== null) store.put(validate(request.result === undefined ? prior : record.data), 'beforeRestore')
            // 恢复备份时连同旧授权的对应关系一起清空，即使导入的组件 ID 相同也不能继承。
            const apps = d => d?.pages.flatMap(p => p.widgets.filter(w => w.kind === 'app').map(w => w.id)) || []
            const kept = new Set(apps(next))
            for (const id of apps(record.data)) {
              if (prior !== null || !kept.has(id)) store.delete('launcher:' + id)
            }
            if (binding && prior === null && kept.has(binding.id)) {
              if (binding.token) store.put(binding.token, 'launcher:' + binding.id)
              else store.delete('launcher:' + binding.id)
            }
            store.put({ data: next, rev: result }, 'current')
          } catch (error) {
            failure = error
            tx.abort()
          }
        }
      })
    } finally {
      db.close()
    }
  }

  // 每次启动的截止时间标识一次提醒。独立事务去重，不影响正在编辑的布局版本。
  const timerWindow = 24 * 60 * 60 * 1000
  const claimTimer = (id, deadline) => updateTimerLog(id, deadline, true)
  const releaseTimer = (id, deadline) => updateTimerLog(id, deadline, false)
  async function updateTimerLog(id, deadline, claim) {
    const now = Date.now()
    if (!Number.isSafeInteger(deadline) || deadline <= 0 || (claim && (deadline > now || now - deadline > timerWindow))) return false
    const db = await connect()
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction('layout', 'readwrite')
        const store = tx.objectStore('layout')
        const layout = claim ? store.get('current') : null
        const log = store.get('timer-fired')
        let changed = false
        tx.oncomplete = () => resolve(changed)
        tx.onabort = () => reject(new Error('无法读取倒计时的提醒状态。'))
        log.onsuccess = () => {
          // 删除或重置后仍保留一个补发周期内的记录，防止撤销时再次提醒。
          const entries = (log.result || []).filter(entry => now - entry.deadline <= timerWindow)
          const i = entries.findIndex(entry => entry.id === id && entry.deadline === deadline)
          if (claim) {
            if (i >= 0) return
            const active = layout.result?.data.pages.some(p => p.widgets.some(w =>
              w.kind === 'alarm' && w.mode === 'timer' && w.id === id && w.deadline === deadline))
            if (!active) return
            entries.push({ id, deadline })
          } else {
            if (i < 0) return
            entries.splice(i, 1)
          }
          store.put(entries, 'timer-fired')
          changed = true
        }
      })
    } finally {
      db.close()
    }
  }

  async function open(seed) {
    return transact(seed)
  }

  async function saveSnapshot(data, rev, prior = null, binding = null) {
    check(Number.isSafeInteger(rev) && rev >= 0 && rev < Number.MAX_SAFE_INTEGER, '本地版本号无效。')
    const clean = validate(data)
    const version = await transact(null, clean, rev, prior, 'current', binding)
    return { data: clean, rev: version }
  }

  async function save(data, rev, prior = null, binding = null) {
    return (await saveSnapshot(data, rev, prior, binding)).rev
  }

  async function previous() {
    return transact(null, null, null, null, 'beforeRestore')
  }

  function bookmarks(input) {
    const { pages, dock } = validate(input)
    const encode = s => s.replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch])
    const lines = [
      '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      '<TITLE>页舟导航</TITLE>',
      '<H1>页舟导航</H1>',
      '<DL><p>'
    ]
    function group(name, items, indent = '    ') {
      lines.push(indent + '<DT><H3>' + encode(name) + '</H3>', indent + '<DL><p>')
      for (const site of [...items].sort(bySlot)) {
        if (site.items) {
          group(site.name, site.items, indent + '    ')
          continue
        }
        const icon = site.icon ? ' ICON="' + site.icon + '"' : ''
        lines.push(indent + '    <DT><A HREF="' + encode(href(site.url)) + '"' + icon + '>' + encode(site.name) + '</A>')
      }
      lines.push(indent + '</DL><p>')
    }
    pages.forEach((page, i) => group(String(i + 1).padStart(2, '0') + ' · ' + page.name, page.items.concat(page.folders || [])))
    if (dock.length) group('底栏', dock)
    lines.push('</DL><p>', '')
    return lines.join('\r\n')
  }

  const launcher = (id, rev) => transact(null, null, rev, null, 'launcher:' + id)
  globalThis.OrbitStore = Object.freeze({ dockLimit: 5, validate, href, claimTimer, releaseTimer, timerWindow, open, save, saveSnapshot, launcher, previous, bookmarks, free, frameLimit, frameOf, frameSlots, resizeStart, moveStart, placeFolder, normalizeFolder, afterMemberRemoved, releaseTarget, releaseSite, pageLimit, walls, transitions })
})()
