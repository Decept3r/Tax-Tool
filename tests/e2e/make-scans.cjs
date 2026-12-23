// Makes fake scans to test with: node_modules/.bin/electron tests/e2e/make-scans.cjs <folder>
const { app, BrowserWindow } = require('electron'); const fs = require('fs'), path = require('path')
const out = process.argv.at(-1); fs.mkdirSync(out, { recursive: true })
const S = {
  office: `   MAPLE LEAF STATIONERY\n    123 Main St, Barrie ON\n\nDate: 2026-03-14   11:22\n\nPrinter paper 2x     17.98\nInk cartridge black  32.02\n\nSUBTOTAL             50.00\nHST 13%               6.50\nTOTAL               $56.50\n\nHST # 123456789 RT0001\nVISA **** 4821`,
  meal: `     HARBOUR GRILL\n     Restaurant & Bar\n\nMay 6, 2026   12:48 PM\n\n2 Lunch special      38.00\n2 Coffee              6.00\nSUBTOTAL             44.00\nHST                   5.72\nTIP                   8.00\nTOTAL                57.72`,
  gas: `     PETRO-CANADA\n   450 Bayfield St Barrie\n\n2026-05-07 08:15\nREGULAR UNLEADED\n41.203 L @ 1.459\nTOTAL               $60.11\nHST INCLUDED          6.92`,
  pharm: `   LAKESIDE PHARMACY\n\nDate: 2026-06-02\nRx 448213  Amoxicillin\nPatient: Ann Example\nTotal cost           48.10\nPlan paid            30.00\nTOTAL               $18.10\nPAID`,
}
process.on('unhandledRejection', (e) => { console.error(e); app.exit(1) })
app.whenReady().then(async () => {
  // Drawn on a canvas, a little crooked and speckled like a real scan.
  const page = new BrowserWindow({ show: false }); await page.loadURL('data:text/html,<p>')
  const shot = (slips, w, h, type) => page.webContents.executeJavaScript(`(() => {
    const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h}; const x = c.getContext('2d'); x.fillStyle = '#e9e9e6'; x.fillRect(0, 0, c.width, c.height)
    for (const [text, left, rot] of ${JSON.stringify(slips)}) { const lines = text.split('\\n'); x.save(); x.translate(left, 40); x.rotate(rot * Math.PI / 180); x.fillStyle = '#fdfdfb'; x.fillRect(0, 0, 580, lines.length * 36 + 50); x.fillStyle = '#2a2a2a'; x.font = '600 25px "Courier New"'; lines.forEach((l, i) => x.fillText(l, 22, 46 + i * 36)); x.restore() }
    const d = x.getImageData(0, 0, c.width, c.height); let s = 7; for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s % 17) - 8; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n } x.putImageData(d, 0, 0)
    return ${type === 'raw'} ? Array.from(d.data) : c.toDataURL('image/jpeg', 0.82).split(',')[1] })()`)
  fs.writeFileSync(path.join(out, 'office.jpg'), Buffer.from(await shot([[S.office, 40, 0.7]], 680, 760), 'base64'))
  fs.writeFileSync(path.join(out, 'pharmacy.tif'), Buffer.from(require('utif2').encodeImage(Uint8Array.from(await shot([[S.pharm, 40, -0.5]], 680, 560, 'raw')), 680, 560)))
  const both = await shot([[S.meal, 30, -1], [S.gas, 690, 1.1]], 1320, 760)
  const pdf = async (html, name) => { const f = path.join(out, `${name}.html`); fs.writeFileSync(f, html); const w = new BrowserWindow({ show: false }); await w.loadFile(f); fs.writeFileSync(path.join(out, `${name}.pdf`), await w.webContents.printToPDF({ pageSize: 'Letter' })); w.destroy(); fs.rmSync(f) }
  await pdf(`<img style="width:100%" src="data:image/jpeg;base64,${both}">`, 'two-on-a-page')
  await pdf(`<h1>Alectra Hydro</h1><p>Electricity bill</p><p>Bill date: 2026-04-20</p><p>Electricity charges 80.00</p><p>HST 10.40</p><p>Total amount due $90.40</p>`, 'hydro')
  fs.writeFileSync(path.join(out, 'broken.pdf'), 'this is not a pdf'); fs.writeFileSync(path.join(out, 'notes.docx'), 'x')
  app.quit()
})
