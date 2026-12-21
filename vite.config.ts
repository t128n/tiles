import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineHastPlugin, markdownToHtml } from 'satteri'
import { readFileSync, writeFileSync } from 'node:fs'
import { normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, defineConfig, type Plugin, type ViteDevServer } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// The app moved under /app so the site root can serve the landing page.
const base = '/tiles/app/'
const appOutDir = 'dist/app'

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
const builtAt = new Date().toISOString()
const buildId = process.env.TILES_BUILD_ID ?? builtAt

const userDocsDir = normalize(fileURLToPath(new URL('./docs/user', import.meta.url)))
const landingConfig = fileURLToPath(new URL('./vite.landing.config.ts', import.meta.url))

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

// Dev only: /tiles/ is the landing page, served by a second Vite server in
// middleware mode on the landing config, so dev renders and styles it exactly
// as `vite build -c vite.landing.config.ts` does. It starts on the first
// landing request and shares this server's port for live reload.
function landingDev(): Plugin {
  return {
    name: 'tiles-landing-dev',
    apply: 'serve',
    configureServer(server) {
      let landing: Promise<ViteDevServer> | undefined
      server.httpServer?.once('close', () => void landing?.then((dev) => dev.close()))
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? ''
        const path = url.split('?')[0]
        if (path === '/tiles') {
          res.writeHead(302, { location: `/tiles/${url.slice(path.length)}` })
          return res.end()
        }
        if (!path.startsWith('/tiles/') || path === '/tiles/app' || path.startsWith('/tiles/app/')) {
          return next()
        }
        landing ??= createServer({
          configFile: landingConfig,
          server: {
            middlewareMode: true,
            ws: server.httpServer ? { server: server.httpServer } : false,
          },
        })
        landing.then((dev) => dev.middlewares(req, res, next), next)
      })
    },
  }
}

// The feed page (feed/index.html) is its own installable app with its own
// manifest (public/feed/manifest.webmanifest), served by the app's service
// worker. vite-plugin-pwa injects the dashboard manifest into every page, so
// drop it from the feed page, or the browser would install the dashboard.
function feedManifest(): Plugin {
  return {
    name: 'tiles-feed-manifest',
    enforce: 'post',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.path.endsWith('/feed/index.html')) return html
        return html.replace(/<link rel="manifest" href="[^"]*\/tiles\/app\/manifest\.webmanifest"[^>]*>/, '')
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  build: {
    outDir: appOutDir,
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        feed: fileURLToPath(new URL('./feed/index.html', import.meta.url)),
      },
    },
  },
  base,
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  define: {
    __TILES_VERSION__: JSON.stringify(pkg.version),
    __TILES_BUILD__: JSON.stringify(buildId),
    __TILES_BUILT_AT__: JSON.stringify(builtAt),
  },
  plugins: [
    landingDev(),
    userDocs(),
    react(),
    tailwindcss(),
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
        background_color: '#ffffff',
        theme_color: '#0a0a0a',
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
    feedManifest(),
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
