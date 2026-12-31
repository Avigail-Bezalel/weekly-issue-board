import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const clientFile = path => fileURLToPath(new URL('../' + path, import.meta.url))
const bundles = await build({
  root: clientFile(''),
  configFile: false,
  publicDir: false,
  plugins: [react()],
  resolve: { alias: [{ find: /^\.\/api$/, replacement: clientFile('src/demo/demoApi.ts') }] },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: { entry: clientFile('src/demo/main.tsx'), name: 'WeeklyBoardDemo', formats: ['iife'] },
  },
})
const output = [bundles].flat().flatMap(bundle => bundle.output)
const script = output.find(file => file.type === 'chunk' && file.isEntry)
const style = output.find(file => file.type === 'asset' && file.fileName.endsWith('.css'))
if (!script || !style || output.some(file => file !== script && file !== style)) {
  throw new Error('The preview must contain exactly one inline script and stylesheet.')
}
const licenses = await Promise.all(['react', 'react-dom', 'scheduler'].map(async name =>
  name + '\n' + await readFile(clientFile('node_modules/' + name + '/LICENSE'), 'utf8')))
const html = `<!doctype html>
<!-- Generated from client/src/demo and the real board. Rebuild with npm run build:demo in client/. -->
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="connect-src 'none'">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>לוחות שבועיים · Weekly Board Demo</title>
  <style>${style.source}</style>
</head>
<body>
  <div id="root"></div>
  <noscript>יש להפעיל JavaScript כדי לנסות את הלוח. Enable JavaScript to try the board.</noscript>
  <script type="text/plain" id="licenses">${licenses.join('\n\n')}</script>
  <script>${script.code.replace(/<\/script/gi, '<\\/script')}</script>
</body>
</html>
`
await writeFile(clientFile('../ui-preview.html'), html)
