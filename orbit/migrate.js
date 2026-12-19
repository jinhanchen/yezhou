'use strict'
// Browser and CLI share this offline converter. Only project navigation fields.
;(() => {
  const store = globalThis.OrbitStore
  function check(ok, message) {
    if (!ok) throw new Error(message)
  }

  function convert(raw, { icons = new Map() } = {}) {
    const source = raw?.icons
    const settings = raw?.pageSettings ?? raw?.settings
    const tray = raw?.bottomNavIcons ?? raw?.dock ?? []
    check(Array.isArray(source) && source.length >= 1 && source.length <= store.pageLimit &&
      Array.isArray(settings) && settings.length === source.length && Array.isArray(tray),
      '请选择 AiHome 的 global 值或 navigation.json，页签和页面数量须一致。')
    check(raw.grid === undefined || (Array.isArray(raw.grid) && raw.grid.length === 2 &&
      raw.grid[0] === 6 && raw.grid[1] === 12), '仅支持 6 行 12 列的布局。')
    const stats = { pages: source.length, perPage: [], sites: 0, dock: 0, png: 0, letters: 0, widgets: 0 }
    let serial = 0
    function entries(rows, isDock) {
      check(Array.isArray(rows) && rows.length <= (isDock ? 12 : 72), '页面或底栏超出可用格数。')
      const result = []
      for (const item of rows) {
        if (item == null || item.type === 'fake') continue
        if (item.type === 'widget') {
          stats.widgets++
          continue
        }
        check(item.type === 'icon', '遇到不支持的条目类型，请先核对原布局。')
        const fill = item.fill
        const point = Array.isArray(fill) && fill.length === 1 ? fill[0] : fill
        check(Array.isArray(point) && point.length === 2 && point.every(Number.isInteger) &&
          point[0] >= 0 && point[0] < (isDock ? 1 : 6) && point[1] >= 0 && point[1] < 12,
          '有网站的行列位置不符合 6 行 12 列的布局。')
        const logo = typeof item.logo === 'string' ? item.logo : ''
        // Do not copy old image URLs, account metadata, IDs or executable fields.
        const icon = logo.startsWith('data:image/png;base64,') ? logo :
          (/^https?:\/\//i.test(logo) ? icons.get(logo) || '' : '')
        const color = /^(?:#|rgba?\()/i.test(logo) ? logo : ''
        const bg = item.bgc || color
        if (icon) stats.png++
        else stats.letters++
        result.push({
          id: 'link-' + (++serial), name: item.name, url: item.url,
          slot: point[0] * 12 + point[1], icon, bg, origin: icon ? 'original' : color ? 'text' : 'letter'
        })
      }
      return result.sort((a, b) => a.slot - b.slot)
    }
    const pages = source.map((rows, index) => {
      const meta = settings[index]
      const items = entries(rows, false)
      stats.perPage.push(items.length)
      stats.sites += items.length
      const icon = typeof meta?.icon === 'string' && /^pager-[a-z0-9-]{1,42}$/.test(meta.icon)
        ? meta.icon : index ? 'pager-grid' : 'pager-home'
      return { id: 'page-' + (index + 1), name: meta?.name || '第 ' + (index + 1) + ' 页', icon, items }
    })
    const dock = entries(tray, true)
    stats.dock = dock.length
    check(dock.length <= store.dockLimit, '底栏网站超过 5 个。请先在副本中将多出的入口移到导览页。')
    const data = store.validate({
      format: 'Orbit', version: 1, captured: new Date().toISOString(), grid: [6,12], pages, dock,
      prefs: {engine:'google', ai:'chatgpt', wall:'milky', photo:'', remember:true, newTab:true}
    })
    return { data, stats }
  }
  globalThis.YezhouMigration = Object.freeze({ convert })
})()
