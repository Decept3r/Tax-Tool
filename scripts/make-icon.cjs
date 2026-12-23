// Redraws build/icon.png: node_modules/.bin/electron scripts/make-icon.cjs
const { app, BrowserWindow } = require('electron'); const fs = require('fs')
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false }); await w.loadURL('data:text/html,<p>')
  const b = await w.webContents.executeJavaScript(`(() => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); const r = (X, Y, W, H, R, f) => { x.fillStyle = f; x.beginPath(); x.roundRect(X, Y, W, H, R); x.fill() }
    r(16, 16, 480, 480, 104, '#143f31')
    x.fillStyle = '#ffffff'; x.beginPath(); x.moveTo(166, 92); x.lineTo(346, 92); x.lineTo(346, 300); x.lineTo(166, 300); x.fill(); for (const [y, l] of [[126, 116], [160, 88]]) r(196, y, l, 14, 7, '#8fb5a4')
    r(92, 262, 328, 162, 22, '#f0d58c'); r(72, 200, 368, 82, 22, '#fbe7b0'); r(206, 322, 100, 26, 13, '#143f31'); return c.toDataURL('image/png').split(',')[1] })()`)
  fs.writeFileSync('build/icon.png', Buffer.from(b, 'base64')); app.quit()
})
