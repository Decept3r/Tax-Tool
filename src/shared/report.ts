import { bestMedical, claimOf, medicalReceipts, counts, summarize, taxYearOf, type FormSummary } from './calc'
import { heading } from './headings'
import { money, monthName, MONTHS, niceDate, plain } from './money'
import type { Library, Receipt } from './types'

/** The figures to copy into tax software, in the order the form asks for them. */
export interface CopyRow { line: string; name: string; amount: number; hint?: string; strong?: boolean }
/** Lines where the software needs the detail and works out the allowed amount itself. */
const SOFTWARE: Record<string, string> = {
  'p-childcare': 'Enter this in the child care section (Form T778). It works out how much is allowed.',
  'p-moving': 'Enter this in the moving expenses section (Form T1-M). It works out how much is allowed.',
  'p-educator': 'A yearly limit applies. Your software works it out.',
  'p-homeaccess': 'A yearly limit applies. Your software works it out.',
  'p-donations': 'Enter each donation receipt in the donations section.',
  'p-rrsp': 'Enter each RRSP receipt in the RRSP section. Your own limit is on last year’s notice of assessment.',
  'p-employment': 'Enter this in the employment expenses section (Form T777).',
  'p-tuition': 'Enter the amounts from your T2202 slip.',
  'p-political': 'Your software works out the credit.',
}
export function copyRows(f: FormSummary, lib: Library, year: number): CopyRow[] {
  const row = (l: FormSummary['lines'][number]): CopyRow => ({
    line: l.line, name: l.name, amount: l.id === 'stock-close' ? -l.total : l.total,
    hint: SOFTWARE[l.id] ? SOFTWARE[l.id] : l.beforeLimit !== undefined ? `If your software asks for the full amount and halves it for you, enter ${money(l.beforeLimit)}.`
      : l.id === 'stock-close' ? 'Your software takes this off your costs.'
      : l.id === 'car' ? 'If your software has a car worksheet, use the worksheet numbers instead.'
      : l.id === 'home' ? 'If your software has a home office worksheet, use the worksheet numbers instead.' : undefined,
  })
  const medicalRow = (): CopyRow => { const m = bestMedical(lib, year); return { line: '33099', name: heading('p-medical')!.name, amount: m.paid, hint: `Paid from ${niceDate(m.start)} to ${niceDate(m.end)}. Your software asks for these dates, and takes off the part that doesn’t count.` } }
  const rows: CopyRow[] = []
  if (f.kind !== 'personal') rows.push({ line: '', name: f.kind === 'business' ? 'Income (before GST/HST)' : 'Gross rent', amount: f.income })
  if (f.gstCollected && lib.profile.gstMode === 'quick') rows.push({ line: '', name: 'GST/HST you collected', amount: f.gstCollected, hint: 'With the quick method, part of this counts as income. Your software asks for this and your remittance rate. It isn’t in the figure at the bottom.' })
  if (f.kind === 'personal') {
    if (bestMedical(lib, year).count) rows.push(medicalRow())
    // Each dependant has their own limit, so their costs must not be added together.
    const people = new Map<string, number>()
    for (const r of countedReceipts(lib, year)) if (r.heading === 'p-medicalother') { const k = r.patient.trim() || 'someone not named'; people.set(k, (people.get(k) ?? 0) + (r.total ?? 0) - r.reimbursed) }
    for (const [who, amount] of people) rows.push({ line: '33199', name: `Medical expenses for ${who}`, amount, hint: 'Enter this in the section for medical costs of other dependants, one person at a time. Your software works out the allowed part from that person’s income.' })
  }
  rows.push(...f.goods.map(row), ...f.lines.filter((l) => !l.id.startsWith('p-medical')).map(row))
  if (f.kind === 'rental') rows.push({ line: '9949', name: 'Personal portion', amount: f.personalPortion, hint: 'Your software takes this off the total.' })
  if (f.kind !== 'personal') rows.push({ line: '', name: 'What’s left after expenses (before big purchases)', amount: f.net, strong: true })
  return rows
}
export function worksheet(f: FormSummary): { title: string; rows: [string, string][] }[] {
  const out: { title: string; rows: [string, string][] }[] = []
  if (f.car && f.car.byHeading.length) out.push({ title: 'Car worksheet', rows: [
    ['Work km', f.car.businessKm.toLocaleString('en-CA')], ['Total km', f.car.totalKm.toLocaleString('en-CA')], ['Work share', `${(f.car.share * 100).toFixed(1)}%`],
    ...f.car.byHeading.map((r): [string, string] => [r.name[0].toUpperCase() + r.name.slice(1), money(r.amount)]), ['Amount for line 9281', money(f.car.claim)]] })
  if (f.home && (f.home.byHeading.length || f.home.claim)) out.push({ title: 'Home office worksheet', rows: [
    ['Work share of the home', `${(f.home.share * 100).toFixed(1)}%`], ...f.home.byHeading.map((r): [string, string] => [r.name[0].toUpperCase() + r.name.slice(1), money(r.amount)]),
    ['Amount for line 9945', money(f.home.claim)], ['Carry forward to next year', money(f.home.carryOut)]] })
  return out
}
export const belongsName = (lib: Library, r: Receipt): string => (r.belongsTo === 'personal' ? 'Personal' : lib.profile.activities.find((a) => a.id === r.belongsTo)?.name ?? '')
export const countedReceipts = (lib: Library, year: number): Receipt[] =>
  lib.receipts.filter((r) => taxYearOf(r) === year && counts(r, lib.profile) && heading(r.heading)!.group !== 'aside').sort((a, b) => a.date.localeCompare(b.date))
export { claimOf }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const page = (title: string, body: string) => `<!doctype html><html lang="en-CA"><meta charset="utf-8"><title>${esc(title)}</title><style>
@page{size:letter;margin:16mm 15mm}*{box-sizing:border-box}body{font:10.5pt/1.45 "Segoe UI",Arial,sans-serif;color:#17231e;margin:0}
h1{font-size:20pt;margin:0 0 2mm;letter-spacing:-.01em}h2{font-size:13.5pt;margin:9mm 0 2mm;break-after:avoid}h3{font-size:11pt;margin:6mm 0 1mm;break-after:avoid}p{margin:0 0 2mm;max-width:150mm}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:1.7mm 2mm;border-bottom:.2mm solid #cfd9d3;vertical-align:top}th{font-weight:600;border-bottom:.4mm solid #17231e}
.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}tr{break-inside:avoid}.t td{font-weight:700;border-top:.4mm solid #17231e}.m{color:#56665e;font-size:9.5pt}
.wide{font-size:7.2pt}.wide th,.wide td{padding:1.2mm .8mm}.shot{break-before:page}.shot img{max-width:100%;max-height:205mm;display:block;margin-top:4mm}</style>${body}</html>`

export function summaryHtml(lib: Library, year: number, today: string): string {
  const s = summarize(lib, year)
  let b = `<h1>Tax summary for ${year}</h1><p class="m">Made with Shoebox on ${niceDate(today)}. ${s.counted} receipts counted.${s.waiting.count ? ` ${s.waiting.count} more still need checking and are not in these totals.` : ''}</p>
  <p class="m">Sorted to match CRA form lines. Please check these figures before you file. Keep all paper receipts.</p>`
  for (const f of s.forms) {
    b += `<h2>${esc(f.title)} <span class="m">${f.formName}</span></h2><table><tr><th style="width:16mm">Line</th><th>Heading</th><th class="n">Amount</th></tr>`
    const rows = copyRows(f, lib, year)
    for (const r of rows) b += `<tr${r.strong ? ' class="t"' : ''}><td>${r.line}</td><td>${esc(r.name)}${r.hint ? `<div class="m">${esc(r.hint)}</div>` : ''}</td><td class="n">${money(r.amount)}</td></tr>`
    if (!rows.length) b += '<tr><td colspan="3">Nothing yet.</td></tr>'
    b += '</table>'
    for (const w of worksheet(f)) b += `<h3>${w.title}</h3><table>${w.rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v}</td></tr>`).join('')}</table>`
    if (f.capital.length) b += `<h3>Big purchases that last (line 9936)</h3><table><tr><th>Date</th><th>Item</th><th class="n">Cost${lib.profile.gstMode === 'regular' && f.kind === 'business' ? ', after tax credits' : ''}</th></tr>${f.capital.map((r) => `<tr><td>${niceDate(r.date)}</td><td>${esc(r.vendor)}${r.description ? `, ${esc(r.description)}` : ''}${r.sharePct < 100 ? ` (${r.sharePct}% work use)` : ''}</td><td class="n">${money(claimOf(r, lib.profile).claim)}</td></tr>`).join('')}</table>`
    if (f.itc) b += `<p class="m" style="margin-top:3mm">GST/HST you may be able to claim back on your GST/HST return: ${money(f.itc)}${f.qst ? `. QST: ${money(f.qst)}` : ''}</p>`
    const m = f.kind === 'personal' ? bestMedical(lib, year) : null
    if (m?.count) {
      b += `<h3>Medical expenses, line 33099</h3><p>Best 12 months: ${niceDate(m.start)} to ${niceDate(m.end)}. Total ${money(m.paid)}. Your software takes off ${money(m.threshold)}${m.usesMax ? ' or less, depending on your income' : ''}.</p>`
    }
    const lines = [...f.goods, ...f.lines]
    if (lines.length) {
      const extra = lines.some((l) => l.months[12]) || f.expenseMonths[12]
      const cells = (m: number[], t: number) => [...m.slice(0, 12), ...(extra ? [m[12]] : []), t].map((v) => `<td class="n">${v ? plain(v) : ''}</td>`).join('')
      b += `<h3>Month by month</h3><table class="wide"><tr><th>Heading</th>${MONTHS.map((m) => `<th class="n">${m}</th>`).join('')}${extra ? '<th class="n">Early next year</th>' : ''}<th class="n">Total</th></tr>${lines.map((l) => `<tr><td>${esc(l.name)}</td>${cells(l.months, l.total)}</tr>`).join('')}</table>`
    }
  }
  return page(`Tax summary ${year}`, b)
}

/** A cover list followed by the receipt pictures, ready to answer a CRA letter about one heading. */
export function letterHtml(lib: Library, year: number, headingId: string, image: (fileId: string, n: number) => string): string {
  const list = headingId === 'p-medical' ? medicalReceipts(lib, year) : countedReceipts(lib, year).filter((r) => r.heading === headingId)
  const h = heading(headingId)!
  let b = `<h1>${esc(h.name)}</h1><p class="m">${h.line ? `CRA line ${h.line}. ` : ''}Tax year ${year}. ${list.length} receipts.</p><table><tr><th>No.</th><th>Date</th><th>Seller</th><th>What it was for</th><th class="n">Paid</th></tr>`
  list.forEach((r, i) => { b += `<tr><td>${i + 1}</td><td>${niceDate(r.date)}</td><td>${esc(r.vendor)}</td><td>${esc([r.description, r.patient && `for ${r.patient}`, r.note].filter(Boolean).join('. '))}${r.reimbursed ? `<div class="m">${money(r.reimbursed)} paid back</div>` : ''}</td><td class="n">${money(r.total)}</td></tr>` })
  b += `<tr class="t"><td></td><td colspan="3">Total paid</td><td class="n">${money(list.reduce((s, r) => s + (r.total ?? 0), 0))}</td></tr></table>`
  list.forEach((r, i) => {
    if (!r.fileId) { b += `<div class="shot"><h3>${i + 1}. ${esc(r.vendor)}, ${niceDate(r.date)}</h3><p>Typed in by hand. No scan.</p></div>`; return }
    for (const n of r.pages) b += `<div class="shot"><h3>${i + 1}. ${esc(r.vendor)}, ${niceDate(r.date)}, ${money(r.total)}</h3><img src="${image(r.fileId, n)}"></div>`
  })
  return page(`${h.name} ${year}`, b)
}

export const safeName = (s: string): string => s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 70) || 'Untitled'
export { monthName }
