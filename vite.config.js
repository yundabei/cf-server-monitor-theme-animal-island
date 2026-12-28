import { defineConfig, loadEnv } from 'vite'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as icons from 'naive-icons'

// Pre-render repeated icon artwork once, without a React root per metric.
const names =
  'Leaf Seedling CloudSun Download Sort Compass Clock Cpu Ram HardDrive ChevronRight Lighthouse PawPrint Flower Starfish Activity Wifi Globe Cat'.split(
    ' ',
  )
const iconPlugin = {
  name: 'island-icons',
  resolveId(id) {
    if (id === 'virtual:island-icons') return '\0' + id
  },
  load(id) {
    if (id !== '\0virtual:island-icons') return
    const sprites = names.map((name) => [
      name,
      renderToStaticMarkup(
        createElement(icons[name + 'Icon'], {
          size: '100%',
          color: 'currentColor',
          strokeWidth: 3,
        }),
      ),
    ])
    // Mirror DownloadIcon's geometry with swapped coral/teal fills to match animal-island-ui's UploadIcon.
    const downloadSvg = sprites.find(([n]) => n === 'Download')[1]
    const uploadSvg = downloadSvg
      .replace('d="M24 8.64 L24 31.68"', 'd="M24 20.16 L24 37.44"')
      .replace('d="M14.4 24 L24 33.6 L33.6 24" fill="#2A9D8F"', 'd="M14.4 20.16 L24 10.56 L33.6 20.16" fill="#E76F51"')
      .replace('fill="#E76F51"></rect>', 'fill="#2A9D8F"></rect>')
    sprites.push(['Upload', uploadSvg])
    return 'export default ' + JSON.stringify(Object.fromEntries(sprites))
  },
}
function origins(value = '') {
  return value
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((src) => {
      const u = new URL(src)
      if (!/^https?:$/.test(u.protocol) || u.origin !== src.replace(/\/$/, ''))
        throw Error('Invalid origin: ' + src)
      return u.origin
    })
}
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
// This must work even when the Vue bundle itself cannot load.
const reportAssetFailure = `window.addEventListener('error', function (event) {
  const el = event.target
  if (el.type !== 'module' && el.rel !== 'stylesheet') return
  const url = new URL(el.src || el.href, location.href)
  if (url.origin !== location.origin || !url.pathname.includes('/assets/')) return
  function show() {
    const notice = document.createElement('p')
    notice.setAttribute('role', 'alert')
    notice.textContent = '主题资源加载失败 · Failed to load theme asset · ' + url.pathname
    document.body.prepend(notice)
    document.getElementById('startup')?.remove()
  }
  if (document.body) show()
  else document.addEventListener('DOMContentLoaded', show, { once: true })
}, true)`
const reporterHash = createHash('sha256').update(reportAssetFailure).digest('base64')
export default defineConfig(async ({ mode, command }) => {
  const demo = mode === 'demo' && command === 'serve'
  const env = demo ? {} : loadEnv(mode, process.cwd(), '')
  const nezha = mode === 'nezha'
  const bases = nezha ? [] : origins(env.API_BASE)
  if (mode === 'pages' && !bases.length) throw Error('API_BASE is required for Pages')
  const connect = [...bases, ...origins(env.CSP_API)].flatMap((o) => [o, o.replace(/^http/, 'ws')]).join(' ')
  const files = [...bases, ...origins(env.CSP_STATIC)].join(' ')
  const cloud = 'https://challenges.cloudflare.com'
  const csp = `default-src 'self'; script-src 'self' 'sha256-${reporterHash}' ${cloud} ${files}; style-src 'self' 'unsafe-inline' ${files}; font-src 'self' data: ${files}; img-src 'self' data: blob: ${files}; frame-src ${cloud}; connect-src 'self' ${cloud} ${connect}; object-src 'none'; base-uri 'self'`
  return {
    base: './',
    publicDir: false,
    resolve: {
      alias: nezha
        ? [
            {
              find: './utils/http',
              replacement: fileURLToPath(new URL('./src/nezha/api.js', import.meta.url)),
            },
            {
              find: '../utils/api',
              replacement: fileURLToPath(new URL('./src/nezha/api.js', import.meta.url)),
            },
            {
              find: '../composables/live',
              replacement: fileURLToPath(new URL('./src/nezha/live.js', import.meta.url)),
            },
          ]
        : [],
    },
    plugins: [
      vue(),
      iconPlugin,
      demo && (await import('./demo/plugin.mjs')).default(),
      {
        name: 'theme-html',
        generateBundle() {
          this.emitFile({
            type: 'asset',
            fileName: 'assets/credits.txt',
            source: readFileSync('THIRD-PARTY.txt', 'utf8'),
          })
        },
        transformIndexHtml(html) {
          const tags = []
          if (bases.length) tags.push({ tag: 'meta', attrs: { name: 'apiBase', content: bases.join(',') } })
          if (env.BACKGROUND_IMAGE)
            tags.push({ tag: 'meta', attrs: { name: 'backgroundImage', content: env.BACKGROUND_IMAGE } })
          if (command === 'build') {
            tags.push({
              tag: 'meta',
              attrs: { 'http-equiv': 'Content-Security-Policy', content: csp },
              injectTo: 'head-prepend',
            })
            // Keep the encoding declaration within the first 1024 bytes.
            html = html.replace('<meta charset="UTF-8">', (tag) => tag + '\n  <script>' + reportAssetFailure + '</script>')
          }
          return {
            html: html.replace('<title></title>', () => '<title>' + escape(env.TITLE || '') + '</title>'),
            tags,
          }
        },
      },
    ],
    build: {
      rollupOptions: {
        onwarn(warn, log) {
          if (warn.code !== 'MODULE_LEVEL_DIRECTIVE' || !warn.message.includes('use client')) log(warn)
        },
      },
    },
  }
})
