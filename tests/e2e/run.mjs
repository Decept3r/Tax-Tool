// Drives the real app. node tests/e2e/run.mjs <offline|claude|manual> <scans> <work folder> [path to installed Shoebox.exe]
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { _electron } from 'playwright-core'
const [mode, scans, work, exe] = process.argv.slice(2)
fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true })
const T = Date.now(), log = (m) => console.log(`[${mode}] ${((Date.now() - T) / 1000).toFixed(1)}s ${m}`)

// A stand-in for Claude that rejects anything the real API would reject.
let requests = 0, fail = '', slow = 250, lastBody
const answer = () => ({ pages: [1], gst_hst: null, pst_qst: null, gst_number: null, currency: 'CAD', patient: null, lasting_purchase: false, amount_clear: true, date_clear: true, heading_clear: true, question: null })
const server = http.createServer((q, r) => { let b = ''; q.on('data', (d) => (b += d)); q.on('end', () => {
  const send = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }
  const err = (c, type, message) => send(c, { type: 'error', error: { type, message } })
  if (q.headers.authorization !== 'Bearer sk-ant-test-good') return err(401, 'authentication_error', 'invalid key')
  if (q.url.startsWith('/v1/models')) return send(200, { data: [{ type: 'model', id: 'claude-sonnet-5-6', display_name: 'S', created_at: '2026-01-01T00:00:00Z' }], has_more: false, first_id: null, last_id: null })
  const j = JSON.parse(b); lastBody = j; requests++
  if (fail) return err(400, 'invalid_request_error', fail)
  try {
    assert.equal(j.model, 'claude-sonnet-5-6'); assert.equal(j.output_config.effort, 'low'); assert.equal(j.thinking, undefined); assert.equal(j.temperature, undefined); assert.equal(j.messages.length, 1)
    const s = j.output_config.format.schema.properties.receipts.items; assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort()); assert.equal(s.additionalProperties, false)
    for (const c of j.messages[0].content) if (c.type === 'image') { const buf = Buffer.from(c.source.data, 'base64'); assert.equal(buf[0], 0xff); assert.ok(buf.length < 5e6) }
  } catch (e) { return err(400, 'invalid_request_error', String(e.message)) }
  const biz = j.output_config.format.schema.properties.receipts.items.properties.belongs_to.enum[0], base = { ...answer(), belongs_to: biz }
  // Tell scans apart by the shape of the picture.
  const img = Buffer.from(j.messages[0].content.find((c) => c.type === 'image').source.data, 'base64'); let w = 0, h = 0
  for (let i = 2; i < img.length;) { const m = img[i + 1], l = img.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) { h = img.readUInt16BE(i + 5); w = img.readUInt16BE(i + 7); break } i += 2 + l }
  if (process.env.SHOW_SIZES) console.log(w, h, img.length)
  const isPdf = w > 1000, small = h < 700
  const receipts = isPdf && img.length < 100000 ? [{ ...base, vendor: 'Alectra Hydro', date: '2026-04-20', total: 90.4, gst_hst: 10.4, description: 'electricity', heading: 'b-home-electricity' }]
    : isPdf ? [{ ...base, vendor: 'Harbour Grill', date: '2026-05-06', total: 57.72, gst_hst: 5.72, description: 'client lunch', heading: 'b-meals' }, { ...base, vendor: 'Petro-Canada', date: '2026-05-07', total: 60.11, gst_hst: 6.92, description: 'gas', heading: 'b-car-fuel' }]
    : small ? [{ ...base, vendor: 'Lakeside Pharmacy', date: '2026-06-02', total: 18.1, description: 'prescription', belongs_to: 'personal', heading: 'p-medical', patient: 'Ann' }]
    : [{ ...base, vendor: 'Maple Leaf Stationery', date: '2026-03-14', total: 56.5, gst_hst: 6.5, description: 'paper and ink', heading: 'unsure', heading_clear: false, question: 'Was the ink for work?' }]
  setTimeout(() => send(200, { id: 'm', type: 'message', role: 'assistant', model: j.model, content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: JSON.stringify({ receipts }) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 4000, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 3000 } }), slow)
}) })
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const env = { ...process.env, SHOEBOX_TEST_DIR: work, SHOEBOX_TEST_HIDE: process.env.SHOW || exe ? '' : '1', SHOEBOX_TEST_API: `http://127.0.0.1:${server.address().port}` }; delete env.ELECTRON_RUN_AS_NODE
const launch = () => _electron.launch(exe ? { executablePath: exe, env } : { args: ['.'], env })
let app = await launch(), p = await app.firstWindow(); p.setDefaultTimeout(15000)
await app.evaluate(({ app }) => { app.on("render-process-gone", (_e, _w, d) => console.error("RENDERER GONE", d.reason, d.exitCode)); app.on("child-process-gone", (_e, d) => console.error("CHILD GONE", d.type, d.reason, d.exitCode)) })
app.process().stderr.on("data", (d) => { if (/GONE|FATAL|ERROR:/.test(String(d))) log(String(d).trim().slice(0, 300)) })
// MINIMISE=1 keeps the window minimised while scans are read, as a person might.
const minimise = (on) => process.env.MINIMISE ? app.evaluate(({ BrowserWindow }, on) => { const w = BrowserWindow.getAllWindows()[0]; if (on) w.minimize(); else w.restore() }, on) : null
const errors = []; const watch = () => { p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) }) }; watch()
await p.setViewportSize({ width: 1320, height: 860 }).catch(() => {})
const pic = (n) => p.screenshot({ path: path.join(work, `${n}.png`) }).catch((e) => log(`no picture ${n}: ${e.message.split('\n')[0]}`))
const lib = () => JSON.parse(fs.readFileSync(path.join(work, 'library/shoebox-data.json'), 'utf8'))
const nav = (n) => p.locator('nav button', { hasText: n }).click()
const until = async (f, what, ms = 60000) => { const t = Date.now(); for (;;) { let v; try { v = await f() } catch { } if (v) return v; if (Date.now() - t > ms) throw new Error(`Timed out: ${what}`); await new Promise((r) => setTimeout(r, 150)) } }
try {
  await pic('01-welcome'); await p.getByRole('button', { name: 'Get started' }).click()
  await p.getByRole('checkbox', { name: /self-employed/ }).check(); await p.getByLabel('Business name').fill('Ann’s Studio'); await p.getByLabel('What do you do?').fill('I cut hair at home'); await pic('02-setup')
  await p.getByRole('button', { name: 'Continue' }).click(); await pic('03-reader')
  if (mode === 'claude') {
    await p.getByRole('radio', { name: /Read with Claude/ }).check()
    await p.getByLabel('Your Claude key').fill('sk-ant-test-bad'); await p.getByRole('button', { name: 'Save key' }).click(); await p.getByText(/That key didn’t work/).waitFor(); log('bad key refused')
    await pic('04-key'); await p.getByLabel('Your Claude key').fill('sk-ant-test-good'); await p.getByRole('button', { name: 'Save key' }).click()
  } else { await p.getByRole('radio', { name: mode === 'manual' ? /Manual/ : /this computer have a try/ }).check(); await p.getByRole('button', { name: 'Finish' }).click() }
  await p.getByRole('heading', { name: 'Add your scanned receipts' }).waitFor(); await pic('05-empty'); log('setup done')
  if (mode === 'claude') assert.ok(!fs.readFileSync(path.join(work, 'app/settings.json'), 'utf8').includes('sk-ant'), 'key must not be stored in plain text')
  // The file picker belongs to the system, so answer it for the app.
  const choose = (paths) => app.evaluate(({ dialog }, x) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: x }) }, paths)
  await p.selectOption('nav select', '2026')
  await choose([scans]); await p.getByRole('button', { name: 'Add a whole folder' }).click(); await minimise(true)
  await until(() => { const l = lib(); return l.files.length === 5 && l.files.every((f) => ['done', 'failed'].includes(f.state)) }, 'reading', 35000); await minimise(false); await p.waitForTimeout(400); await pic('06-receipts'); log('scans read')
  let l = lib(); assert.equal(l.files.find((f) => f.name === 'broken.pdf').state, 'failed')
  for (const r of l.receipts) log(`   ${r.status} | ${r.vendor} | ${r.date} | ${r.total} | gst ${r.gst} | ${r.heading} | ${r.reasons.join(' / ')}`)
  await choose([scans]); await p.getByRole('button', { name: 'Add a whole folder' }).click(); await p.getByText(/Skipped 5 you already added/).waitFor(); assert.equal(lib().files.length, 5)

  await p.getByRole('button', { name: mode === 'manual' ? 'Fill them in' : 'Check them now' }).click(); await p.waitForTimeout(500); await pic('07-review')
  const fix = { 'office.jpg': ['Maple Leaf Stationery', '2026-03-14', '56.50', 'b-office'], 'two-on-a-page.pdf': ['Harbour Grill', '2026-05-06', '57.72', 'b-meals'], 'hydro.pdf': ['Alectra Hydro', '2026-04-20', '90.40', 'b-home-electricity'], 'pharmacy.tif': ['Lakeside Pharmacy', '2026-06-02', '18.10', 'p-medical'] }
  const waiting = l.receipts.filter((r) => r.status === 'check')
  if (mode === 'manual') { assert.equal(waiting.length, 4); assert.ok(waiting.every((r) => !r.vendor && r.total === null)); assert.equal(requests, 0) }
  for (const r of waiting) {
    const f = fix[l.files.find((x) => x.id === r.fileId).name]; const d = p.getByRole('dialog')
    await d.getByLabel('Seller', { exact: true }).fill(f[0]); await d.getByLabel('Date').fill(f[1]); await d.getByLabel('Total paid, with tax').fill(f[2])
    await d.getByLabel('What was it for?').selectOption(f[3].startsWith('p-') ? 'personal' : { index: 0 }); await d.getByLabel('CRA heading').selectOption(f[3]); 
    if (mode === 'manual' && f[0] === 'Harbour Grill') {
      await d.getByRole('button', { name: 'Add another receipt from this scan' }).click(); await until(() => lib().receipts.length === 5, 'second receipt', 5000)
      await d.getByLabel('Seller', { exact: true }).fill('Harbour Grill'); await d.getByLabel('Date').fill(f[1]); assert.equal(await d.getByLabel('CRA heading').inputValue(), 'b-meals', 'a known shop fills in its heading'); await d.getByLabel('Total paid, with tax').fill(f[2]); await d.getByText('Is this one already in?').waitFor(); await pic('07b-manual')
      await d.getByLabel('Seller', { exact: true }).fill('Petro-Canada'); await d.getByLabel('Date').fill('2026-05-07'); await d.getByLabel('Total paid, with tax').fill('60.11'); await d.getByLabel('CRA heading').selectOption('b-car-fuel')
    }
    await d.getByRole('button', { name: mode === 'manual' ? 'Save receipt' : 'Looks good' }).click(); await p.waitForTimeout(80)
  }
  await p.getByRole('dialog').waitFor({ state: 'detached' }); await until(() => lib().receipts.every((r) => r.status === 'ok'), 'all checked'); log('all checked'); await pic('08-sorted')

  // Typing a date by keyboard works, and Escape keeps what was typed.
  { const id = lib().receipts.find((r) => /Maple/.test(r.vendor)).id, get = () => lib().receipts.find((r) => r.id === id); await p.locator('.ruled .rowbtn', { hasText: 'Maple' }).click(); const d = p.getByRole('dialog'); await d.getByLabel('Date').click({ position: { x: 20, y: 20 } }); await p.keyboard.press('ControlOrMeta+A'); await p.keyboard.type('20260315'); if (await d.getByLabel('Date').inputValue() !== '2026-03-15') { await d.getByLabel('Date').click({ position: { x: 20, y: 20 } }); await p.keyboard.type('03152026') } assert.equal(await d.getByLabel('Date').inputValue(), '2026-03-15'); await d.getByLabel('Date').fill('2026-03-14'); await d.getByLabel('Note (optional)').fill('kept'); await p.keyboard.press('Escape'); await d.waitFor({ state: 'detached' }); await until(() => get().note === 'kept' && get().status === 'ok', 'escape keeps edits', 5000); log('typed date and Escape keep edits') }
  await nav('Income'); await p.getByLabel('Date').fill('2026-02-10'); await p.getByLabel('Amount').fill('1,500'); await p.getByLabel('Who paid you').fill('Clients'); await p.getByRole('button', { name: 'Add income' }).click(); await p.getByText('$1,500.00').first().waitFor(); await pic('09-income')
  await nav('Extra claims'); await p.getByRole('radio', { name: /Home is where I do most/ }).check(); await p.getByLabel('Size of your work space').fill('150'); await p.getByLabel('Size of your whole home').fill('1500'); await p.getByLabel(/All km driven/).fill('10000'); await p.getByLabel('Work km').fill('2500'); await p.waitForTimeout(200); await pic('10-claims'); await p.getByRole('heading', { name: 'Driving for work' }).scrollIntoViewIfNeeded(); await pic('10b-claims')
  await nav('Totals'); await p.waitForTimeout(200); await pic('11-totals'); const table = await p.locator('.ledger').innerText()
  assert.match(table, /28\.86/); assert.match(table, /56\.50/)
  if (mode !== 'offline') assert.match(table, /15\.03/); else assert.match(table, /9\.04/)
  await nav('File my taxes'); await p.waitForTimeout(200); await pic('12-file'); await p.getByText('Copy your numbers').scrollIntoViewIfNeeded(); await p.waitForTimeout(100); await pic('12b-file')
  await p.getByRole('button', { name: 'Everything, sorted into folders' }).click(); await p.getByText('Saved.').waitFor({ timeout: 40000 })
  await p.getByRole('button', { name: 'Make the PDF' }).click(); await until(() => fs.readdirSync(work).some((f) => f.startsWith('Receipts 2026')), 'letter')
  const tree = fs.readdirSync(path.join(work, 'Taxes 2026'), { recursive: true }).map(String); log(`export:\n      ${tree.join('\n      ')}`); assert.ok(tree.some((t) => t.endsWith('.xlsx')) && tree.some((t) => t.endsWith('.pdf')))
  // Pointing Shoebox at a folder that holds its own library and exports must add nothing.
  { const n = lib().files.length; await nav('Receipts'); await choose([path.join(work, 'library')]); await p.getByRole('button', { name: 'Add a whole folder' }).click(); await p.getByText('No scans were found there.').waitFor(); await choose([path.join(work, 'Taxes 2026')]); await p.getByRole('button', { name: 'Add a whole folder' }).click(); await p.waitForTimeout(400); assert.equal(lib().files.length, n); log('own folders skipped') }
  await nav('Settings'); await pic('13-settings'); await p.getByRole('button', { name: 'Make a backup' }).click(); await p.getByText('Backup saved and checked.').waitFor(); await nav('Help'); await pic('14-help')

  if (mode === 'claude') {
    // Out of credit: stop, keep the scan, carry on afterwards.
    const extra = path.join(work, 'extra.jpg'); fs.writeFileSync(extra, Buffer.concat([fs.readFileSync(path.join(scans, 'office.jpg')), Buffer.from('x')])); fail = 'Your credit balance is too low to access the Anthropic API.'
    await nav('Receipts'); await choose([extra]); await p.getByRole('button', { name: 'Add scans' }).click(); await p.getByText(/out of credit/).waitFor(); await pic('15-paused'); fail = ''; await p.locator('.warn').getByRole('button', { name: 'Try again' }).click()
    await until(() => lib().files.some((f) => f.name === 'extra.jpg' && f.state === 'done'), 'resume'); const x = lib().receipts.at(-1); assert.equal(x.status, 'check'); assert.ok(x.reasons.some((r) => /same as another/.test(r))); log(`remembered and flagged as duplicate; spent US$${lib().spentUsd.toFixed(4)}; ${requests} requests`)
    // Closing in the middle of reading: the scan is picked up again on reopening.
    const late = path.join(work, "late.jpg"); fs.writeFileSync(late, Buffer.concat([fs.readFileSync(path.join(scans, "office.jpg")), Buffer.from("yy")])); slow = 3000; await choose([late]); await p.getByRole("button", { name: "Add scans" }).click(); await until(() => lib().files.some((f) => f.name === "late.jpg" && f.state !== "done"), "late scan saved", 8000)
    const n = lib().receipts.length; await app.close(); assert.notEqual(lib().files.find((f) => f.name === "late.jpg").state, "done", "closed too late to test this"); app = await launch(); p = await app.firstWindow(); p.setDefaultTimeout(15000); watch(); await until(() => lib().files.find((f) => f.name === "late.jpg").state === "done" && lib().receipts.length === n + 1, "interrupted scan picked up", 20000); slow = 250; log("interrupted scan picked up after reopening")
    fs.writeFileSync(path.join(work, 'request.json'), JSON.stringify({ ...lastBody, messages: '(pictures)' }, null, 1))
  }
  if (mode === 'manual') {
    // A key added later: Claude reads the scans nobody has started on, and leaves the rest alone.
    assert.equal(requests, 0, 'manual mode sends nothing'); const n = lib().receipts.length
    const extra = path.join(work, 'extra.jpg'); fs.writeFileSync(extra, Buffer.concat([fs.readFileSync(path.join(scans, 'pharmacy.tif')).subarray(0, 0), fs.readFileSync(path.join(scans, 'office.jpg')), Buffer.from('z')])); await nav('Receipts'); await choose([extra]); await p.getByRole('button', { name: 'Add scans' }).click(); await p.getByText('1 receipt to fill in').waitFor()
    await nav('Settings'); await p.getByRole('radio', { name: /Read with Claude/ }).click(); await p.getByLabel('Your Claude key').fill('sk-ant-test-good'); await pic('16-settings-key'); await p.getByRole('button', { name: 'Save key' }).click(); await p.getByText(/Claude is ready/).waitFor()
    await nav('Receipts'); await p.getByRole('button', { name: 'Let Claude read 1 empty one' }).click(); await until(() => lib().receipts.at(-1).readBy === 'claude', 'handed to Claude', 15000); assert.equal(lib().receipts.length, n + 1); log('empty scan handed to Claude')
  }
  // Close and reopen: everything is still there.
  const before = lib().receipts.length; await app.close(); app = await launch(); p = await app.firstWindow(); watch(); await p.getByRole('heading', { name: 'Receipts', level: 1 }).waitFor(); assert.equal(lib().receipts.length, before)
  const bad = errors.filter((e) => !/could not open scan/.test(e)); assert.deepEqual(bad, []); log('PASS')
} catch (e) { await pic('99-failed'); console.error(`[${mode}] FAIL`, e.message, errors); process.exitCode = 1 } finally { await app.close().catch(() => {}); server.close() }
