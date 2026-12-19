'use strict'

// Read only the JSON files explicitly named by the caller and, with --icons,
// numbered PNGs in the manifest's own folder. Never open a browser profile.
const fs = require('node:fs')
const path = require('node:path')
require('../orbit/model.js')
require('../orbit/migrate.js')

const MiB = 1024 * 1024
const usage = 'node tools/migrate.cjs INPUT.json [OUTPUT.json] [--icons ICONS.json]'

class PublicError extends Error {}
function check(ok, message) {
  if (!ok) throw new PublicError(message)
}

function jsonPath(name) {
  check(name && !name.startsWith('-') && /\.json$/i.test(name), usage)
  const absolute = path.resolve(name)
  check(!/^[\\/]{2}/.test(absolute) && !absolute.slice(path.parse(absolute).root.length).includes(':'),
    '请选择本机 JSON 文件。')
  const dir = fs.realpathSync.native(path.dirname(absolute))
  return path.join(dir, path.basename(absolute))
}

function read(file, limit, png = false) {
  const before = fs.lstatSync(file)
  check(before.isFile() && (!png || before.nlink === 1), '请使用普通文件，图标不能是链接。')
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0) | (fs.constants.O_NONBLOCK || 0))
  try {
    const stat = fs.fstatSync(fd)
    const invalid = '文件大小超限、为空或读取时发生变化。'
    check(stat.isFile() && stat.dev === before.dev && stat.ino === before.ino &&
      stat.size > 0 && stat.size <= limit, invalid)
    // Bound allocations even if another process is still writing the export.
    const bytes = Buffer.alloc(stat.size)
    for (let offset = 0; offset < bytes.length;) {
      const count = fs.readSync(fd, bytes, offset, bytes.length - offset, offset)
      check(count > 0, invalid)
      offset += count
    }
    check(fs.fstatSync(fd).size === bytes.length, invalid)
    return bytes
  } finally {
    fs.closeSync(fd)
  }
}

function json(file, limit) {
  const bytes = read(file, limit)
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new PublicError('无法解析 JSON，请检查 UTF-8 编码和文件内容。')
  }
}

function loadIcons(file) {
  const entries = json(file, 4 * MiB)
  const invalid = '图标清单格式无效，请检查地址和同目录的编号 PNG。'
  check(Array.isArray(entries) && entries.length <= 10000, invalid)
  const icons = new Map()
  let remaining = 24 * MiB
  for (const entry of entries) {
    if (entry?.file === null) continue // Original text and color icons have no file.
    check(typeof entry?.url === 'string' && /^https?:\/\//i.test(entry.url) &&
      !icons.has(entry.url) && typeof entry.file === 'string' && /^icon-\d{3,4}\.png$/.test(entry.file), invalid)
    globalThis.OrbitStore.href(entry.url)
    const bytes = read(path.join(path.dirname(file), entry.file), Math.min(MiB, remaining), true)
    remaining -= bytes.length
    check(bytes.length >= 45 && bytes.readBigUInt64BE(0) === 0x89504e470d0a1a0an &&
      bytes.toString('ascii', 12, 16) === 'IHDR' &&
      bytes.subarray(-8).toString('ascii', 0, 4) === 'IEND' &&
      [16, 20].every(offset => bytes.readUInt32BE(offset) > 0 && bytes.readUInt32BE(offset) <= 4096),
      'PNG 图标无效或边长超过 4096 像素。')
    icons.set(entry.url, 'data:image/png;base64,' + bytes.toString('base64'))
  }
  return icons
}

function writeBackup(file, data) {
  const repo = fs.realpathSync.native(path.resolve(__dirname, '..'))
  const relative = path.relative(repo, file)
  check(path.isAbsolute(relative) || relative.startsWith('..' + path.sep), '请将个人备份保存在项目目录之外。')
  const content = JSON.stringify(data)
  check(Buffer.byteLength(content) <= 48 * MiB, '备份超过 48 MiB，无法导入。')
  fs.writeFileSync(file, content, { flag: 'wx', mode: 0o600 })
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') return console.log(usage)
  const option = args.indexOf('--icons')
  check(option === -1 || option === args.length - 2, usage)
  const files = option === -1 ? args : args.slice(0, option)
  check(files.length === 1 || files.length === 2, usage)
  const input = jsonPath(files[0])
  const output = files.length === 2 ? jsonPath(files[1]) : null
  const raw = json(input, 48 * MiB)
  const icons = option === -1 ? new Map() : loadIcons(jsonPath(args[option + 1]))
  const { data, stats } = globalThis.YezhouMigration.convert(raw, { icons })
  if (output) writeBackup(output, data)
  console.log(JSON.stringify({ written: Boolean(output), ...stats }))
}

try {
  main(process.argv.slice(2))
} catch (error) {
  // Native errors and parser diagnostics can contain private paths or JSON.
  const message = error instanceof PublicError ? error.message :
    error.code === 'EEXIST' ? '输出文件已存在，请使用新的文件名。' :
    error.code ? '无法读写本地文件，请检查路径和权限。' :
    '无法转换，请检查导览页、网址、图标及其位置是否有效。'
  console.error(message)
  process.exitCode = 1
}
