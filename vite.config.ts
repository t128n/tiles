import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineHastPlugin, markdownToHtml } from 'satteri'
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The app moved under /app so the site root can serve the landing page.
const base = '/tiles/app/'
const appOutDir = 'dist/app'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const builtAt = new Date().toISOString()
const buildId = process.env.TILES_BUILD_ID ?? builtAt

const userDocsDir = normalize(fileURLToPath(new URL('./docs/user', import.meta.url)))
const landingDir = normalize(fileURLToPath(new URL('./landing', import.meta.url)))
const mediaDir = normalize(fileURLToPath(new URL('./media', import.meta.url)))

const externalLinks = defineHastPlugin({
  name: 'tiles-external-links',
  element: {
    filter: ['a'],
    visit(node, ctx) {
      const href = node.properties?.href
      if (typeof href === 'string' && /^https?:/i.test(href)) {
        ctx.setProperty(node, 'target', '_blank')
        ctx.setProperty(node, 'rel', ['noreferrer'])
      }
    },
  },
})

// Markdown from docs/user is compiled to HTML at build time, so no Markdown
// parser ships to the browser and a broken doc fails the build.
function userDocs(): Plugin {
  return {
    name: 'tiles-user-docs',
    enforce: 'pre',
    transform(source, id) {
      const [file, query] = id.split('?')
      const path = normalize(file)
      if (query !== 'help' || !path.startsWith(userDocsDir + sep)) return

      const heading = /^#\s+(.+?)\s*$/m.exec(source)
      if (!heading) throw new Error(`${file} needs a "# Heading" for the help dialog.`)

      const body = source.replace(heading[0], '')
      const { html } = markdownToHtml(body, { hastPlugins: [externalLinks] })

      return {
        code: `export default ${JSON.stringify({ title: heading[1], html })}`,
        map: null,
      }
    },
  }
}

// Dev only (configureServer never runs in build): serve landing/ and media/
// at /tiles/, mirroring build-site.mjs, so the landing page can be checked
// in `bun run dev`. The app on base /tiles/app/ is left untouched and the
// production output is unchanged.
function landingDev(): Plugin {
  const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff2': 'font/woff2',
    '.mp4': 'video/mp4',
    '.json': 'application/json',
  }
  return {
    name: 'tiles-landing-dev',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next()
        const url = req.url ?? ''
        const queryAt = url.indexOf('?')
        const rawPath = queryAt === -1 ? url : url.slice(0, queryAt)
        let path: string
        try {
          path = decodeURIComponent(rawPath)
        } catch {
          return next()
        }
        if (path === '/tiles') {
          res.writeHead(302, { location: queryAt === -1 ? '/tiles/' : `/tiles/${url.slice(queryAt)}` })
          return res.end()
        }
        if (!path.startsWith('/tiles/') || path === '/tiles/app' || path.startsWith('/tiles/app/')) {
          return next()
        }
        const rel = path.slice('/tiles/'.length)
        const fromMedia = rel.startsWith('media/')
        const root = fromMedia ? mediaDir : landingDir
        const file = normalize(join(root, rel === '' ? 'index.html' : fromMedia ? rel.slice('media/'.length) : rel))
        if (file !== root && !file.startsWith(root + sep)) return next()
        let size: number
        try {
          const stat = statSync(file)
          if (!stat.isFile()) return next()
          size = stat.size
        } catch {
          return next()
        }
        res.writeHead(200, {
          'content-type': types[extname(file)] ?? 'application/octet-stream',
          'content-length': size,
        })
        if (req.method === 'HEAD') return res.end()
        createReadStream(file).pipe(res)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  build: {
    outDir: appOutDir,
  },
  base,
  define: {
    __TILES_VERSION__: JSON.stringify(pkg.version),
    __TILES_BUILD__: JSON.stringify(buildId),
    __TILES_BUILT_AT__: JSON.stringify(builtAt),
  },
  plugins: [
    landingDev(),
    userDocs(),
    svelte(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: null,
      manifest: {
        name: 'tiles',
        short_name: 'tiles',
        description: 'A local-first start page for the links you keep close.',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#f5f5f5',
        theme_color: '#1e1e1e',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,json}'],
        globIgnores: ['**/version.json'],
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [new RegExp(`^${base}version\\.json`)],
        cleanupOutdatedCaches: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
    {
      name: 'tiles-version',
      closeBundle() {
        writeFileSync(
          resolve(appOutDir, 'version.json'),
          JSON.stringify(
            {
              version: pkg.version,
              buildId,
              builtAt,
            },
            null,
            2,
          ),
        )
      },
    },
  ],
})
