import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow } from 'electron'
import ExcelJS from 'exceljs'
import { heading } from '../shared/headings'
import { summarize } from '../shared/calc'
import { MONTHS, plain } from '../shared/money'
import { belongsName, claimOf, copyRows, countedReceipts, letterHtml, safeName, summaryHtml, worksheet } from '../shared/report'
import type { Library } from '../shared/types'
import { EXPORT_MARK, type Store } from './store'

const FMT = '#,##0.00;[Red]-#,##0.00'
export async function excel(lib: Library, year: number, file: string) {
  const wb = new ExcelJS.Workbook(); wb.creator = 'Shoebox'
  const s = summarize(lib, year)
  const names = new Set<string>()
  const sheetName = (n: string) => { const base = n.replace(/[\\/?*[\]:']/g, ' ').trim().slice(0, 25) || 'Sheet'; let x = base, i = 2; while (names.has(x.toLowerCase())) x = `${base} ${i++}`; names.add(x.toLowerCase()); return x }
  const head = (r: ExcelJS.Row) => { r.font = { bold: true, color: { argb: 'FFFFFFFF' } }; r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D5B47' } }; r.alignment = { vertical: 'middle', wrapText: true } }

  for (const f of s.forms) {
    const extra = [...f.goods, ...f.lines].some((l) => l.months[12])
    const cols = [...MONTHS, ...(extra ? ['Early next year'] : [])]
    const ws = wb.addWorksheet(sheetName(f.title), { views: [{ state: 'frozen', xSplit: 2, ySplit: 3 }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } })
    ws.columns = [{ width: 8 }, { width: 46 }, ...cols.map(() => ({ width: 11.5 })), { width: 13.5 }]
    ws.addRow([`${f.title}, ${year}`]).font = { bold: true, size: 15 }
    ws.addRow([`${f.formName}. ${s.waiting.count ? `${s.waiting.count} receipts still need checking and are not included.` : 'All receipts for the year have been checked.'}`]).font = { color: { argb: 'FF56665E' } }
    head(ws.addRow(['Line', 'Heading', ...cols, 'Year total']))
    const last = ws.getColumn(cols.length + 2).letter
    const put = (line: string, name: string, months: number[]) => {
      const r = ws.addRow([line, name, ...months.slice(0, cols.length).map((v) => v / 100)])
      r.getCell(cols.length + 3).value = { formula: `SUM(C${r.number}:${last}${r.number})`, result: months.slice(0, cols.length).reduce((a, b) => a + b, 0) / 100 }
      for (let i = 3; i <= cols.length + 3; i++) r.getCell(i).numFmt = FMT
      return r
    }
    if (f.kind !== 'personal') put('', f.kind === 'business' ? 'Income (before GST/HST)' : 'Gross rent', f.incomeMonths)
    const first = ws.rowCount + 1
    for (const l of [...f.goods, ...f.lines]) put(l.line, l.name, l.months)
    if (f.goods.length + f.lines.length) {
      const end = ws.rowCount
      const r = ws.addRow(['', f.kind === 'personal' ? 'Total' : 'Total expenses'])
      const all = [...f.goods, ...f.lines]
      for (let i = 3; i <= cols.length + 3; i++) {
        const c = ws.getColumn(i).letter
        const v = i === cols.length + 3 ? all.reduce((a, l) => a + l.total, 0) : all.reduce((a, l) => a + l.months[i - 3], 0)
        r.getCell(i).value = { formula: `SUM(${c}${first}:${c}${end})`, result: v / 100 }; r.getCell(i).numFmt = FMT
      }
      r.font = { bold: true }; r.border = { top: { style: 'medium' } }
    }
    ws.addRow([])
    head(ws.addRow(['Line', 'To copy into your tax software', 'Amount']))
    for (const c of copyRows(f, lib, year)) { const r = ws.addRow([c.line, c.name, c.amount / 100, c.hint ?? '']); r.getCell(3).numFmt = FMT; if (c.strong) r.font = { bold: true } }
    if (f.itc) ws.addRow(['', 'GST/HST you may be able to claim back', f.itc / 100]).getCell(3).numFmt = FMT
    if (f.qst) ws.addRow(['', 'QST you may be able to claim back', f.qst / 100]).getCell(3).numFmt = FMT
    for (const w of worksheet(f)) { ws.addRow([]); head(ws.addRow(['', w.title, ''])); for (const [k, v] of w.rows) ws.addRow(['', k, v]).getCell(3).alignment = { horizontal: 'right' } }
    if (f.capital.length) { ws.addRow([]); head(ws.addRow(['9936', 'Big purchases that last', 'Cost', 'Date'])); for (const c of f.capital) { const r = ws.addRow(['', [c.vendor, c.description].filter(Boolean).join(', '), claimOf(c, lib.profile).claim / 100, c.date]); r.getCell(3).numFmt = FMT } }
  }

  const all = wb.addWorksheet(sheetName('Every receipt'), { views: [{ state: 'frozen', ySplit: 1 }] })
  all.columns = [['Date', 12], ['Seller', 28], ['What it was for', 34], ['For', 18], ['Line', 8], ['Heading', 38], ['Paid', 12], ['GST/HST', 11], ['PST/QST', 11], ['Paid back', 11], ['Share %', 9], ['Counted', 12], ['Seller GST/HST no.', 20], ['Note', 30], ['Scan', 26]].map(([header, width]) => ({ header: String(header), width: Number(width) }))
  head(all.getRow(1)); all.autoFilter = { from: 'A1', to: 'O1' }
  const files = new Map(lib.files.map((f) => [f.id, f.name]))
  for (const r of countedReceipts(lib, year)) {
    const h = heading(r.heading)!
    // Car, home and big purchases are worked out for the year as a whole, not one receipt at a time.
    const counted = ['main', 'goods'].includes(h.group) ? claimOf(r, lib.profile).claim / 100 : 'See worksheet'
    const row = all.addRow([r.date, r.vendor, [r.description, r.patient && `for ${r.patient}`].filter(Boolean).join(', '), belongsName(lib, r), h.line || (h.group === 'car' ? '9281' : '9945'), h.name, (r.total ?? 0) / 100, r.gst / 100, r.pst / 100, r.reimbursed / 100, r.sharePct, counted, r.gstNumber, r.note, files.get(r.fileId) ?? 'Typed in by hand'])
    for (const i of [7, 8, 9, 10, 12]) row.getCell(i).numFmt = FMT
  }
  const inc = lib.income.filter((i) => i.date.startsWith(`${year}-`)).sort((a, b) => a.date.localeCompare(b.date))
  if (inc.length) {
    const ws = wb.addWorksheet(sheetName('Income')); ws.columns = [['Date', 12], ['From', 30], ['For', 20], ['Amount', 13], ['GST/HST collected', 18]].map(([header, width]) => ({ header: String(header), width: Number(width) })); head(ws.getRow(1))
    for (const i of inc) { const r = ws.addRow([i.date, i.payer, lib.profile.activities.find((a) => a.id === i.activityId)?.name ?? '', i.amount / 100, i.gst / 100]); r.getCell(4).numFmt = FMT; r.getCell(5).numFmt = FMT }
  }
  await wb.xlsx.writeFile(file)
}

async function toPdf(html: string, file: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shoebox-'))
  const win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
  try {
    const src = path.join(dir, 'page.html'); fs.writeFileSync(src, html)
    await win.loadFile(src)
    fs.writeFileSync(file, await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font:8px Segoe UI,Arial;width:100%;text-align:center;color:#56665e">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>' }))
  } finally { win.destroy(); fs.rmSync(dir, { recursive: true, force: true }) }
}
export const summaryPdf = (lib: Library, year: number, file: string, today: string) => toPdf(summaryHtml(lib, year, today), file)
export const letterPdf = (lib: Library, year: number, headingId: string, file: string, store: Store) => toPdf(letterHtml(lib, year, headingId, (id, n) => pathToFileURL(store.page(id, n)).href), file)

/** One folder per heading. A scan with one receipt is copied as is; otherwise its page pictures are used. */
export async function sortedFolder(lib: Library, year: number, parent: string, store: Store, today: string): Promise<string> {
  let root = path.join(parent, `Taxes ${year}`), i = 2
  while (fs.existsSync(root)) root = path.join(parent, `Taxes ${year} (${i++})`)
  fs.mkdirSync(root, { recursive: true })
  fs.writeFileSync(path.join(root, EXPORT_MARK), 'Made by Shoebox. This stops these copies from being added again as new scans.')
  const files = new Map(lib.files.map((f) => [f.id, f]))
  const perFile = new Map<string, number>(); lib.receipts.forEach((r) => perFile.set(r.fileId, (perFile.get(r.fileId) ?? 0) + 1))
  const slips = lib.receipts.filter((r) => r.heading === 'p-slip' && (!r.date || r.date.startsWith(`${year}`)))
  for (const r of [...countedReceipts(lib, year), ...slips]) {
    const f = files.get(r.fileId); if (!f) continue
    const h = heading(r.heading)!
    const dir = path.join(root, safeName(belongsName(lib, r)), safeName(`${h.line ? `${h.line} ` : ''}${h.name}`))
    fs.mkdirSync(dir, { recursive: true })
    const base = safeName(`${r.date || 'No date'} ${r.vendor || 'Receipt'}${r.total !== null ? ` $${plain(r.total)}` : ''}`)
    const whole = perFile.get(r.fileId) === 1
    const sources = whole ? [{ from: store.original(f.id, f.ext), ext: f.ext, tag: '' }] : r.pages.map((n) => ({ from: store.page(f.id, n), ext: 'jpg', tag: r.pages.length > 1 ? ` page ${n}` : '' }))
    for (const src of sources) {
      let to = path.join(dir, `${base}${src.tag}.${src.ext}`), k = 2
      while (fs.existsSync(to)) to = path.join(dir, `${base}${src.tag} (${k++}).${src.ext}`)
      if (fs.existsSync(src.from)) fs.copyFileSync(src.from, to)
    }
  }
  await excel(lib, year, path.join(root, `Receipts and totals ${year}.xlsx`))
  await summaryPdf(lib, year, path.join(root, `Tax summary ${year}.pdf`), today)
  return root
}
