// The app builds into dist/app/ so the landing page can own the site root.
import { cpSync, existsSync } from 'node:fs'

if (!existsSync('dist/app/index.html')) {
  throw new Error('dist/app/index.html is missing. Run vite build first.')
}

cpSync('landing/index.html', 'dist/index.html')
cpSync('landing/sw.js', 'dist/sw.js')
cpSync('landing/assets', 'dist/assets', { recursive: true })
cpSync('media', 'dist/media', { recursive: true })
