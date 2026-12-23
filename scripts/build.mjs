// Builds the window (Vite) and the desktop side (esbuild) into dist/.
import { cpSync, mkdirSync, rmSync } from 'node:fs'
import { build as esbuild } from 'esbuild'
import { build as vite } from 'vite'

rmSync('dist', { recursive: true, force: true })
const node = { bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron', 'tesseract.js'], minify: true, legalComments: 'none' }
await Promise.all([
  esbuild({ ...node, entryPoints: ['src/main/main.ts'], outfile: 'dist/main/main.cjs' }),
  esbuild({ ...node, entryPoints: ['src/main/preload.ts'], outfile: 'dist/main/preload.cjs' }),
  vite({ logLevel: 'warn' }),
])
// PDF.js loads these at run time for unusual fonts and picture formats.
mkdirSync('dist/renderer/pdf', { recursive: true })
for (const d of ['cmaps', 'standard_fonts', 'wasm']) cpSync(`node_modules/pdfjs-dist/${d}`, `dist/renderer/pdf/${d}`, { recursive: true })
