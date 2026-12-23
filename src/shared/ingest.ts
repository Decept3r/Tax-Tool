import { findDuplicate, maybeCapital, vendorKey } from './calc'
import { heading, UNSURE } from './headings'
import { isDate, shortDate } from './money'
import { guessHeading, readText } from './offline'
import type { Library, Receipt, ScanFile } from './types'

/** What Claude sends back for each receipt. Kept in step with the schema in main/claude.ts. */
export interface RawReceipt {
  pages: number[]
  vendor: string
  date: string | null
  total: number | null
  gst_hst: number | null
  pst_qst: number | null
  gst_number: string | null
  currency: string
  description: string
  belongs_to: string
  heading: string
  patient: string | null
  lasting_purchase: boolean
  amount_clear: boolean
  date_clear: boolean
  heading_clear: boolean
  question: string | null
}

const cents = (n: number | null) => (n === null || !Number.isFinite(n) ? null : Math.round(n * 100))
export const TYPE_IN = 'Type in what the receipt says.'
let seq = 0
export const newId = (): string => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 8)}`

export function blankReceipt(over: Partial<Receipt> = {}): Receipt {
  return {
    id: newId(), fileId: '', pages: [], status: 'check', vendor: '', date: '', total: null, gst: 0, pst: 0, gstNumber: '', currency: 'CAD',
    description: '', belongsTo: 'personal', heading: UNSURE, sharePct: 100, reimbursed: 0, patient: '', claimedBefore: false, note: '', reasons: [],
    readBy: 'hand', createdAt: new Date().toISOString(), ...over,
  }
}

/** Uses what the person chose last time for this shop. Returns true when it did. `clear` means the reader was already sure. */
function remember(r: Receipt, lib: Library, clear: boolean): boolean {
  const m = recall(lib, r.vendor)
  if (!m) return false
  // A clear reading that differs is a different kind of purchase, such as family groceries from a shop also used for work. Ask.
  if (clear && (r.heading !== m.heading || r.belongsTo !== m.belongsTo)) {
    r.reasons.push(`Last time you put this shop under “${heading(m.heading)!.name}”. Is “${heading(r.heading)!.name}” right this time?`); return false
  }
  r.heading = m.heading; r.belongsTo = m.belongsTo; r.sharePct = m.sharePct
  return true
}

function finish(r: Receipt, lib: Library, today: string, others: Receipt[], known: boolean, lasting: boolean): Receipt {
  const h = heading(r.heading)
  const why = r.reasons
  if (h?.group === 'aside') { r.reasons = h.id === 'p-slip' ? [] : why; r.status = r.reasons.length ? 'check' : 'ok'; return r }
  if (r.total === null) why.push('The total was hard to read.')
  if (!r.date) why.push('The date was hard to read.')
  else if (r.date > today) why.push('The date is in the future.')
  if (!h) why.push('Not sure which heading this belongs under.')
  if (r.currency !== 'CAD') why.push(`This is in ${r.currency}. The CRA needs Canadian dollars.`)
  if (r.total !== null && Math.abs(r.gst) > Math.abs(r.total) * 0.16) why.push('The GST/HST looks too high.')
  if (h?.form !== 'personal' && h?.group === 'main' && (lasting || maybeCapital(r))) why.push('This might be a big purchase that lasts for years. If so, choose “Big purchases that last”.')
  if (!known && h?.id === 'b-utilities') why.push('What share of this bill is for work?')
  const dup = findDuplicate(r, others)
  if (dup) why.push(`This looks the same as another receipt: ${dup.vendor || 'no name'}, ${shortDate(dup.date)}.`)
  r.reasons = [...new Set(why)]
  r.status = r.reasons.length ? 'check' : 'ok'
  return r
}

export function fromClaude(raw: RawReceipt[], file: ScanFile, lib: Library, today: string): Receipt[] {
  const out: Receipt[] = []
  for (const x of raw) {
    const h = heading(x.heading)
    const acts = lib.profile.activities
    const r = blankReceipt({
      fileId: file.id, readBy: 'claude',
      pages: [...new Set(x.pages)].filter((n) => Number.isInteger(n) && n >= 1 && n <= file.pageCount),
      vendor: x.vendor.trim(), date: x.date && isDate(x.date) ? x.date : '', total: cents(x.total), gst: cents(x.gst_hst) ?? 0, pst: cents(x.pst_qst) ?? 0,
      gstNumber: x.gst_number ?? '', currency: (x.currency || 'CAD').toUpperCase().slice(0, 3), description: x.description.trim(), patient: x.patient ?? '',
      heading: h ? h.id : UNSURE,
      belongsTo: h?.form === 'personal' ? 'personal' : acts.some((a) => a.id === x.belongs_to && (!h || a.kind === h.form)) ? x.belongs_to : acts.find((a) => a.kind === h?.form)?.id ?? 'personal',
    })
    if (!r.pages.length) r.pages = [1]
    if (!x.amount_clear && r.total !== null) r.reasons.push('Please check the total against the picture.')
    if (!x.date_clear && r.date) r.reasons.push('Please check the date against the picture.')
    const known = h?.group === 'aside' && h.id === 'p-slip' ? false : remember(r, lib, x.heading_clear && !!h)
    if (!known && (!x.heading_clear || !h)) r.reasons.push(x.question?.trim() || 'Please check the heading.')
    out.push(finish(r, lib, today, [...lib.receipts, ...out], known, x.lasting_purchase))
  }
  return out
}

/** One receipt per page, because plain text reading cannot tell receipts on a page apart. */
export function fromText(pages: string[], file: ScanFile, lib: Library, today: string): Receipt[] {
  const out: Receipt[] = []
  pages.forEach((text, i) => {
    if (pages.length > 1 && text.replace(/\s/g, '').length < 15) {
      out.push(blankReceipt({ fileId: file.id, readBy: 'offline', pages: [i + 1], belongsTo: lib.profile.activities[0]?.id ?? 'personal', reasons: ['Nothing could be read on this page. If it is blank, delete it. If not, type it in.'] })); return
    }
    const t = readText(text, today)
    const g = guessHeading(text, lib.profile)
    const r = blankReceipt({
      fileId: file.id, readBy: 'offline', pages: [i + 1], vendor: t.vendor, date: t.date, total: t.total, gst: t.gst, pst: t.pst, gstNumber: t.gstNumber,
      heading: g?.heading ?? UNSURE, belongsTo: g?.belongsTo ?? lib.profile.activities[0]?.id ?? 'personal',
    })
    r.reasons.push('Read without Claude. Please check every box.')
    if (t.dateUnclear) r.reasons.push('The day and month could be the other way around.')
    const known = remember(r, lib, false)
    const done = finish(r, lib, today, [...lib.receipts, ...out], known, false)
    done.status = 'check'
    if (!done.reasons.length) done.reasons = ['Read without Claude. Please check every box.']
    out.push(done)
  })
  return out
}

/** Manual mode: one empty receipt per page, to fill in beside its picture. */
export function byHand(file: ScanFile, lib: Library): Receipt[] {
  return Array.from({ length: file.pageCount }, (_, i) => blankReceipt({ fileId: file.id, pages: [i + 1], belongsTo: lib.profile.activities[0]?.id ?? 'personal', reasons: [TYPE_IN] }))
}
/** Still empty, so nothing is lost if Claude reads the scan instead. */
export const untouched = (r: Receipt) => r.readBy === 'hand' && !!r.fileId && r.status === 'check' && !r.vendor && !r.date && r.total === null && !r.description && !r.note && r.heading === UNSURE

/** What the person chose last time for this shop, if it was always the same. */
export function recall(lib: Library, vendor: string) {
  const m = lib.vendors[vendorKey(vendor)]
  if (!m || m.mixed || !heading(m.heading) || (m.belongsTo !== 'personal' && !lib.profile.activities.some((a) => a.id === m.belongsTo))) return undefined
  return { heading: m.heading, belongsTo: m.belongsTo, sharePct: m.sharePct }
}

/** Called when a person confirms a receipt, so the next one from this shop sorts itself. */
export function learn(lib: Library, r: Receipt): Library['vendors'] {
  const k = vendorKey(r.vendor)
  if (!k || !heading(r.heading) || r.heading === 'p-slip' || heading(r.heading)!.group === 'capital') return lib.vendors
  const old = lib.vendors[k]
  const same = !old || (old.heading === r.heading && old.belongsTo === r.belongsTo)
  // Two different answers for one shop means it sells different things, so stop guessing.
  return { ...lib.vendors, [k]: { heading: r.heading, belongsTo: r.belongsTo, sharePct: r.sharePct, mixed: old?.mixed || !same } }
}
