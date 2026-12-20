import tailwindcss from '@tailwindcss/vite'
import { cpSync, createReadStream, statSync } from 'node:fs'
import { join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, runnerImport, type Plugin } from 'vite'

// The landing page at the site root (/tiles/). It is React rendered to static
// markup at build time, styled by the app's own theme (src/styles/theme.css),
// and ships no JavaScript beyond the inline theme script in landing/index.html.
// Built first: it empties dist/, then the app build writes dist/app/.

const src = fileURLToPath(new URL('./src', import.meta.url))
const page = fileURLToPath(new URL('./landing/Landing.tsx', import.meta.url))
const root = fileURLToPath(new URL('./landing', import.meta.url))
const mediaDir = normalize(fileURLToPath(new URL('./media', import.meta.url)))

function prerender(): Plugin {
  return {
    name: 'tiles-landing-prerender',
    transformIndexHtml: {
      // Before Vite's own HTML pass, so the icons in the markup get bundled.
      order: 'pre',
      async handler(html) {
        const { module } = await runnerImport<{ renderLanding(): string }>(page, {
          resolve: { alias: { '@': src } },
        })
        return html.replace('<!--landing-->', module.renderLanding())
      },
    },
    // The page renders outside the module graph, so a source edit reloads it.
    handleHotUpdate({ file, server }) {
      if (/\.tsx?$/.test(file)) server.ws.send({ type: 'full-reload' })
    },
  }
}

// media/ is served at /tiles/media/ in dev and copied to dist/media/ in build.
function media(): Plugin {
  let outDir = ''
  return {
    name: 'tiles-landing-media',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    configureServer(server) {
      server.middlewares.use('/tiles/media/', (req, res, next) => {
        const file = normalize(join(mediaDir, decodeURIComponent((req.url ?? '').split('?')[0])))
        if (!file.startsWith(mediaDir + sep)) return next()
        try {
          const stat = statSync(file)
          if (!stat.isFile()) return next()
          res.writeHead(200, { 'content-length': stat.size })
          createReadStream(file).pipe(res)
        } catch {
          next()
        }
      })
    },
    writeBundle() {
      cpSync(mediaDir, join(outDir, 'media'), { recursive: true })
    },
  }
}

export default defineConfig({
  root,
  // Its own dependency cache: in dev this config runs as a second Vite server
  // next to the app's, and a shared node_modules/.vite lets one server's
  // re-optimization invalidate the other's dependency hash (504s, blank app).
  cacheDir: fileURLToPath(new URL('./node_modules/.vite-landing', import.meta.url)),
  base: '/tiles/',
  publicDir: 'public',
  appType: 'mpa',
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // Site icons stay files: cacheable, and the HTML stays small.
    assetsInlineLimit: 0,
  },
  resolve: {
    alias: { '@': src },
  },
  plugins: [prerender(), media(), tailwindcss()],
})
