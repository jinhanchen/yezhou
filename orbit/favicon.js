'use strict'
;(() => {
  const maxFile = 4 * 1024 * 1024
  const maxWeb = 2 * 1024 * 1024
  const timeout = (signal, ms) => signal
    ? AbortSignal.any([signal, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms)

  function siteOf(value) {
    let u
    try { u = new URL(value) } catch {}
    if (!u || !['https:', 'http:'].includes(u.protocol) || !u.hostname ||
        !/^(?:[a-z0-9._-]+|\[[a-f0-9:]+\])$/i.test(u.hostname) || u.username || u.password)
      throw new Error('请填写不含账号密码的 HTTP 或 HTTPS 网址。')
    return u
  }

  // Check actual bytes instead of trusting a filename or server's Content-Type.
  async function picture(blob, remote, signal) {
    if (!(blob instanceof Blob) || !blob.size || blob.size > maxFile)
      throw new Error('请选择不超过 4 MB 的图片。')
    signal.throwIfAborted()
    const head = new Uint8Array(await blob.slice(0, 512).arrayBuffer())
    const tag = (...bytes) => bytes.every((v, i) => head[i] === v)
    let type = ''
    if (tag(137,80,78,71,13,10,26,10)) type = 'image/png'
    else if (tag(255,216,255)) type = 'image/jpeg'
    else if (tag(0,0,1,0)) type = 'image/x-icon'
    else if (tag(82,73,70,70) && String.fromCharCode(...head.slice(8,12)) === 'WEBP') type = 'image/webp'
    else if (remote && blob.size < 256 * 1024 &&
      /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(new TextDecoder().decode(head))) {
      // Render an SVG only as an inert image, never as document markup.
      const source = await blob.text()
      if (!/<!DOCTYPE|<!ENTITY|<script|<foreignObject|\bon\w+\s*=|(?:href|src)\s*=\s*["'](?!#)|@import|url\s*\(\s*(?!#)/i.test(source))
        type = 'image/svg+xml'
    }
    if (!type) throw new Error('请选择 PNG、JPG、WebP 或 ICO 图片。')
    const src = URL.createObjectURL(blob.slice(0, blob.size, type))
    const img = new Image()
    const invalid = () => new Error('无法读取图标，请尝试其他图片。')
    try {
      await new Promise((resolve, reject) => {
        signal.throwIfAborted()
        const stop = () => reject(signal.reason)
        signal.addEventListener('abort', stop, {once:true})
        const done = fn => () => {
          signal.removeEventListener('abort', stop)
          fn()
        }
        img.onload = done(resolve)
        img.onerror = done(() => reject(invalid()))
        img.src = src
      })
      const w = img.naturalWidth, h = img.naturalHeight
      if (!w || !h || Math.max(w,h) > 4096) throw new Error('请使用长宽不超过 4096 像素的图标。')
      signal.throwIfAborted()
      const canvas = document.createElement('canvas')
      // 按缩放前的原始尺寸比较，不能把补到 128px 的小图误认成高清图。
      const vector = type === 'image/svg+xml'
      const size = vector ? 256 : Math.max(128, Math.min(256, Math.max(w,h)))
      canvas.width = canvas.height = size
      const ctx = canvas.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      const scale = size / Math.max(w,h)
      ctx.drawImage(img,(size-w*scale)/2,(size-h*scale)/2,w*scale,h*scale)
      if (!ctx.getImageData(0,0,size,size).data.some((x,i) => i%4 === 3 && x > 15)) throw invalid()
      return {icon:canvas.toDataURL('image/png'), detail:Math.round(Math.min(w,h)*(vector?scale:Math.min(scale,1)))}
    } finally {
      img.removeAttribute('src')
      URL.revokeObjectURL(src)
    }
  }

  async function raster(file) {
    return (await picture(file, false, AbortSignal.timeout(6000))).icon
  }

  async function cached(value, signal) {
    if (location.protocol !== 'chrome-extension:' || !globalThis.chrome?.runtime?.getURL) return ''
    const u = siteOf(value), task = timeout(signal, 2500)
    async function read(page) {
      const endpoint = new URL(chrome.runtime.getURL('/_favicon/'))
      endpoint.searchParams.set('pageUrl', page)
      endpoint.searchParams.set('size', '128')
      const response = await fetch(endpoint, {signal:task,credentials:'omit',redirect:'error',cache:'no-store'})
      return response.ok ? (await picture(await response.blob(), true, task)).icon : ''
    }
    try {
      // Chrome also returns a PNG with status 200 when the site isn't cached.
      const fallback = await read('https://orbit-no-favicon.invalid/')
      for (const page of new Set([u.href, u.origin + '/'])) {
        const icon = await read(page)
        if (icon && icon !== fallback) return icon
      }
    } catch { signal?.throwIfAborted() }
    return ''
  }

  async function download(url, signal, kind = 'image') {
    const headerOnly = kind === 'head'
    const limit = kind === 'image' ? maxWeb : 256 * 1024
    const response = await fetch(url, {
      credentials:'omit', referrerPolicy:'no-referrer', redirect:'error', cache:'no-store',
      signal:timeout(signal, 3800)
    })
    if (!response.ok || !response.body ||
        (!headerOnly && Number(response.headers.get('content-length')) > limit)) {
      await response.body?.cancel()
      throw new Error('图标地址不可用。')
    }
    const reader = response.body.getReader()
    const chunks = []
    let count = 0
    try {
      while (true) {
        const {value, done} = await reader.read()
        if (done) break
        if (count + value.length > limit && !headerOnly) throw new Error('图标过大。')
        chunks.push(value.subarray(0,limit-count))
        count += value.length
        if (headerOnly && (count >= limit || /<\/head\s*>/i.test(new TextDecoder().decode(value)))) break
      }
    } finally { reader.cancel().catch(() => {}) }
    return new Blob(chunks)
  }

  function localURL(raw, base, origin) {
    if (typeof raw !== 'string' || !raw.trim() || raw.length > 2048) return ''
    try {
      const url = siteOf(new URL(raw,base).href)
      if (url.origin !== origin) return ''
      url.hash = ''
      return url.href
    } catch { return '' }
  }

  // 只提取首页链接和同源清单中的图标，不把网页内容插入扩展页面。
  async function links(html, origin, signal) {
    const candidates = new Map()
    let manifest = ''
    function add(href, sizes, fallback) {
      if (!href) return
      let rank = /\.svg(?:\?|$)/i.test(href) ? 256 : fallback
      if (typeof sizes === 'string') {
        for (const [,w,h] of sizes.matchAll(/\b(\d+)x(\d+)\b/gi))
          rank = Math.max(rank, Math.min(256,Number(w),Number(h)))
      }
      candidates.set(href,Math.max(rank,candidates.get(href)||0))
    }
    const head = html.split(/<\/head\s*>|<body\b/i,1)[0]
    for (const [tag] of head.matchAll(/<link\s[^<>]{1,2048}>/gi)) {
      const attrs = Object.create(null)
      for (const [,key,a,b,c] of tag.matchAll(/\s+([a-z][a-z0-9-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi))
        attrs[key.toLowerCase()] = a ?? b ?? c
      if (!attrs.href || !attrs.rel) continue
      const href = localURL(attrs.href.replace(/&amp;/gi,'&'),origin+'/',origin)
      if (/^manifest$/i.test(attrs.rel.trim())) manifest ||= href
      if (/(^|\s)(icon|apple-touch-icon(-precomposed)?)(\s|$)/i.test(attrs.rel))
        add(href,attrs.sizes,/apple/i.test(attrs.rel) ? 180 : 32)
    }
    if (manifest) {
      try {
        const blob = await download(manifest,signal,'manifest')
        const icons = JSON.parse(await blob.text())?.icons
        if (Array.isArray(icons)) for (const item of icons.slice(0,32))
          add(localURL(item?.src,manifest,origin),item?.sizes,32)
      } catch { signal.throwIfAborted() }
    }
    return [...candidates].sort((a,b) => b[1]-a[1]).slice(0,4).map(([href]) => href)
  }

  async function fetchSite(value, signal, minimum = 0) {
    const {protocol,hostname,origin} = siteOf(value)
    const api = globalThis.chrome?.permissions
    if (location.protocol !== 'chrome-extension:' || !api)
      throw new Error('请在 Chrome 扩展的新标签页中使用抓取功能。')
    signal?.throwIfAborted()
    const permission = {origins:[protocol+'//'+hostname+'/*']}
    // Run from the authorization click. Check existing access before requesting
    // anything so we never remove the user's pre-existing grant.
    let previous
    try { previous = await api.contains(permission) }
    catch { throw new Error('无法确认已有的网站权限，请在扩展详情中检查。') }
    signal?.throwIfAborted()
    if (!previous) {
      let granted
      try { granted = await api.request(permission) }
      catch { throw new Error('无法请求本站权限，请检查 Chrome 网站访问设置。') }
      if (!granted) throw new Error('未授权访问该站，可使用文字图标或上传图片。')
    }
    try {
      const task = timeout(signal, 10000)
      task.throwIfAborted()
      let candidates = []
      try {
        const header = await download(origin+'/',task,'head')
        candidates = await links(await header.text(),origin,task)
      } catch { task.throwIfAborted() }
      let best = null
      const defaults = ['/apple-touch-icon.png','/favicon.svg','/favicon.png','/favicon.ico']
      const urls = new Set([...candidates,...defaults.map(path=>origin+path)])
      for (const href of urls) {
        if (best && (best.detail >= 256 || (!candidates.includes(href) && best.detail >= Math.max(minimum,128)))) break
        try {
          const image = await download(href,task)
          const result = await picture(image,true,task)
          if (!best || result.detail > best.detail) best = result
        } catch {
          signal?.throwIfAborted()
          if (task.aborted && best) break
          task.throwIfAborted()
        }
      }
      signal?.throwIfAborted()
      if (best && best.detail < minimum) throw new Error('网站只提供了较小的图标，已保留当前预览。')
      if (best) return best.icon
      throw new Error('本站没有可用图标，可以上传图片或使用首字母。')
    } catch (error) {
      signal?.throwIfAborted()
      if (error.name === 'TimeoutError') throw new Error('读取网站超时，请稍后再试。')
      throw error
    } finally {
      if (!previous) {
        let removed = false
        try { removed = await api.remove(permission) || !(await api.contains(permission)) } catch {}
        if (!removed) {
          const error = new Error('无法撤销此次授权，请在扩展详情中检查 '+hostname+' 的网站访问权限。')
          error.name = 'PermissionCleanupError'
          throw error
        }
      }
    }
  }

  globalThis.OrbitLogo = Object.freeze({cached,fetchSite,raster})
})()
